import { test, expect } from "./studio-fixture";
import { openTab } from "./panels.js";
import type { Page } from "@playwright/test";
import { copyFile, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { TEMPLATE_CATALOG } from "../../src/reports/core/templates.js";

const roots = new Set<string>();
test.beforeEach(async ({ page }) => {
  await page.route("**/api/pick-directory", (route) => route.fulfill({ json: { path: "", unavailable: false } }));
  await page.addInitScript(() => {
    if (window.top !== window) return;
    localStorage.setItem("uiux-language", "en");
  });
});
test.afterEach(async () => {
  for (const root of roots) await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  roots.clear();
});
async function folder() {
  const root = await mkdtemp(path.join(os.tmpdir(), "uiux-report-case-"));
  roots.add(root);
  return root;
}
async function start(page: Page, root: string, flow: "Create new report" | "Open existing report") {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Report Studio/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: flow }).click();
  const field = page.getByPlaceholder("/path/to/reports");
  await expect(field).not.toHaveValue("");
  // The last folder is opened again by itself. Its name differs from `root` where the temporary folder is a link.
  if (await field.inputValue() !== root) {
    await field.fill(root);
    await page.getByRole("button", { name: "Use folder" }).click();
  }
  await expect(page.getByRole("button", { name: "Use folder" })).toBeDisabled();
}
const pick = (page: Page, file: string) => page.locator(".rs-files button").filter({ hasText: file }).first().click();
async function saveNative(page: Page) {
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();
}

const SIGNATURES = { pdf: "%PDF-", html: "<!doctype html", csv: "", xlsx: "PK\u0003\u0004", docx: "PK\u0003\u0004" } as const;
async function exportAll(page: Page) {
  for (const [format, signature] of Object.entries(SIGNATURES)) {
    await page.getByRole("combobox", { name: "Export" }).selectOption(format);
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export", exact: true }).click();
    const anyway = page.getByRole("button", { name: "Download anyway" });
    const first = await Promise.race([download.then(() => "file"), anyway.waitFor().then(() => "warning", () => "file")]);
    if (first === "warning") await anyway.click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(new RegExp(`\\.${format}$`));
    const bytes = await readFile((await file.path())!);
    expect(bytes.length, format).toBeGreaterThan(0);
    expect(bytes.toString("latin1", 0, 40).toLowerCase().trimStart().startsWith(signature.toLowerCase()), `${format} signature`).toBe(true);
  }
}

for (const template of TEMPLATE_CATALOG) {
  test(`a new ${template.id} report can be created, edited, saved, reopened and exported`, async ({ page }) => {
    const root = await folder();
    await start(page, root, "Create new report");
    await page.locator(".rs-template").filter({ has: page.getByText(template.name.en, { exact: true }) }).click();
    await page.getByRole("button", { name: "Create report", exact: true }).click();
    await expect(page.locator(".rs-page")).toBeVisible();
    const name = `${template.id}.report.json`;
    expect(await readdir(root)).toEqual([name]);
    const before = JSON.parse(await readFile(path.join(root, name), "utf8"));
    await openTab(page, "left", "Add");
    await page.getByRole("button", { name: "Add text", exact: true }).click();
    await page.getByRole("textbox", { name: "Content", exact: true }).fill("Checked by hand");
    await saveNative(page);
    const saved = JSON.parse(await readFile(path.join(root, name), "utf8"));
    const elements = (document: any) => document.bands.flatMap((band: any) => band.elements);
    expect(elements(saved).filter((element: any) => element.props?.text === "Checked by hand")).toHaveLength(1);
    expect(elements(saved).filter((element: any) => element.props?.text !== "Checked by hand")).toEqual(elements(before));
    await start(page, root, "Open existing report");
    await pick(page, name);
    await expect(page.locator(".rs-page").getByText("Checked by hand")).toBeVisible();
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    await expect(page.frameLocator("iframe").getByText("Checked by hand").first()).toBeVisible();
    await exportAll(page);
  });
}

for (const name of ["invoice", "statement"]) {
  test(`an existing ${name}.report.json is updated without touching anything else`, async ({ page }) => {
    const root = await folder();
    const file = path.join(root, `${name}.report.json`);
    await copyFile(path.resolve(`fixtures/reports/synthetic/${name}.report.json`), file);
    const before = JSON.parse(await readFile(file, "utf8"));
    const all = before.bands.flatMap((band: any) => band.elements);
    const target = all.find((element: any) => element.type === "text" && !element.locked);
    const removed = all.filter((element: any) => element.type === "text" && !element.locked && element !== target).at(-1);
    await start(page, root, "Open existing report");
    await pick(page, `${name}.report.json`);
    const object = page.locator(`.rs-el[data-id="${target.id}"]`);
    await object.click();
    await page.getByRole("textbox", { name: "Content", exact: true }).fill("Updated title");
    await object.click();
    await page.keyboard.press("ArrowDown");
    const box = await page.locator(`.rs-el[data-id="${target.id}"]`).boundingBox();
    expect(box).not.toBeNull();
    await page.locator(`.rs-el[data-id="${removed.id}"]`).click();
    await page.keyboard.press("Delete");
    await expect(page.locator(`.rs-el[data-id="${removed.id}"]`)).toHaveCount(0);
    expect(JSON.parse(await readFile(file, "utf8")), "nothing is written before Save").toEqual(before);
    await saveNative(page);
    const saved = JSON.parse(await readFile(file, "utf8"));
    const expected = structuredClone(before);
    const moved = saved.bands.flatMap((band: any) => band.elements).find((element: any) => element.id === target.id);
    expect(moved.box.y).toBeGreaterThan(target.box.y);
    for (const band of expected.bands) {
      band.elements = band.elements.filter((element: any) => element.id !== removed.id);
      for (const element of band.elements) if (element.id === target.id) { element.props.text = "Updated title"; element.box.y = moved.box.y; }
    }
    expect(saved).toEqual(expected);
    expect(await readdir(root), "no backup file").toEqual([`${name}.report.json`]);
    await exportAll(page);
  });
}

async function yrfVariants() {
  const minimal = await readFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), "utf8");
  const pages = JSON.parse(minimal);
  const second = structuredClone(pages.layout.pages[0]);
  for (const band of second.bands) for (const object of band.objects) {
    object.name = `second_${object.name}`;
    if (object.caption) object.caption = `Second ${object.caption}`;
  }
  pages.layout.pages.push(second);
  const vendor = JSON.parse(minimal);
  vendor.vendorExtension = { keep: [1, 2.50, "π"], nested: { flag: null } };
  vendor.layout.pages[0].bands[1].objects[0].vendorHint = "do not lose";
  return {
    minimal: { source: minimal, page: 0, object: "textbox · tb", caption: "Isi contoh" },
    "multi-page": { source: JSON.stringify(pages, null, 2), page: 1, object: "textbox · second_tb", caption: "Second Isi contoh" },
    "BOM and CRLF": { source: "\uFEFF" + minimal.replace(/\r?\n/g, "\r\n"), page: 0, object: "textbox · tb", caption: "Isi contoh" },
    "vendor properties": { source: JSON.stringify(vendor, null, 4), page: 0, object: "textbox · tb", caption: "Isi contoh" },
    "single line": { source: JSON.stringify(JSON.parse(minimal)), page: 0, object: "textbox · tb", caption: "Isi contoh" },
  };
}
async function selectYrf(page: Page, title: string) {
  await openTab(page, "left", "Layers");
  const folded = page.locator('.yrf-left .ui-tree-toggle[aria-expanded="false"]');
  while (await folded.count()) await folded.first().click();
  await page.locator(".yrf-left").getByTitle(title, { exact: true }).click();
}
for (const variant of ["minimal", "multi-page", "BOM and CRLF", "vendor properties", "single line"] as const) {
  test(`an existing .yrf (${variant}) changes only the edited bytes`, async ({ page }) => {
    const { source, page: pageIndex, object, caption } = (await yrfVariants())[variant];
    const root = await folder();
    const file = path.join(root, "existing.yrf");
    await writeFile(file, source);
    await start(page, root, "Open existing report");
    await pick(page, "existing.yrf");
    await expect(page.locator(".yrf")).toBeVisible();
    if (pageIndex) await page.locator(".yrf-page-selector select").selectOption({ value: String(pageIndex) });
    await selectYrf(page, object);
    await page.getByLabel("Caption").fill("Teks diperbarui");
    expect(await readFile(file, "utf8")).toBe(source);
    await page.getByRole("button", { name: "Save", exact: true }).last().click();
    await expect(page.getByText(/Original updated/)).toBeVisible();
    expect(await readFile(file, "utf8")).toBe(source.replace(`"${caption}"`, '"Teks diperbarui"'));
    await openTab(page, "left", "Add");
    await page.locator(".yrf-palette").getByRole("button", { name: "Text" }).click();
    await page.getByLabel("Caption").fill("Objek baru");
    await page.getByRole("button", { name: "Save", exact: true }).last().click();
    await expect.poll(() => readFile(file, "utf8")).toContain("Objek baru");
    const text = await readFile(file, "utf8");
    expect(text.startsWith("\uFEFF")).toBe(source.startsWith("\uFEFF"));
    const saved = JSON.parse(text.replace(/^\uFEFF/, ""));
    const objects = (document: any) => [...(document.layout.reportHeader?.objects ?? []), ...document.layout.pages.flatMap((entry: any) => entry.bands.flatMap((band: any) => band.objects))];
    const original = JSON.parse(source.replace(/^\uFEFF/, ""));
    expect(objects(saved)).toHaveLength(objects(original).length + 1);
    if (variant === "vendor properties") {
      expect(saved.vendorExtension).toEqual(original.vendorExtension);
      expect(saved.layout.pages[0].bands[1].objects[0].vendorHint).toBe("do not lose");
    }
    // The save lock may still be there for a moment after the new content is readable.
    await expect.poll(() => readdir(root), "no backup file").toEqual(["existing.yrf"]);
  });
}
