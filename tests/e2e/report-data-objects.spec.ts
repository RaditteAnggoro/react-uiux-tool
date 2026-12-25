import { test, expect } from "./studio-fixture";
import { openReportFile, openSection, openTab } from "./panels";
import type { Page } from "@playwright/test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { buildTemplate, serializeReport } from "../../dist/reports/index.js";

const RED = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const roots = new Set<string>();
test.beforeEach(async ({ page }) => {
  await page.route("**/api/pick-directory", (route) => route.fulfill({ json: { path: "", unavailable: false } }));
  await page.addInitScript(() => {
    if (window.top !== window) return;
    localStorage.setItem("uiux-language", "en");
    localStorage.setItem("uiux-theme", "light");
  });
});
test.afterEach(async () => {
  for (const root of roots) await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  roots.clear();
});

type Item = { id: string; type: string; props: Record<string, unknown>; bindings?: { path: string } };
type Saved = { watermark?: Record<string, unknown>; bands: Array<{ elements: Item[] }> };
async function openBlank(page: Page, name: string) {
  const root = await mkdtemp(path.join(os.tmpdir(), "uiux-data-objects-"));
  roots.add(root);
  const file = path.join(root, `${name}.report.json`);
  await writeFile(file, serializeReport({ ...(buildTemplate("blank") as object), title: name, bands: [{ id: "body", kind: "detail", height: 120, elements: [] }] } as never));
  await openReportFile(page, file);
  await expect(page.locator(".rs-page")).toBeVisible();
  await page.locator('.rs-band[data-band-id="body"]').click({ position: { x: 300, y: 300 } });
  return async () => {
    await page.locator(".rs-bar").getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.locator(".rs-dirty")).toHaveText("Saved");
    const text = await readFile(file, "utf8");
    return { text, report: JSON.parse(text) as Saved, items: (JSON.parse(text) as Saved).bands[0]!.elements };
  };
}
const add = async (page: Page, name: string) => { await openTab(page, "left", "Add"); await page.locator(".rs-palette").getByRole("button", { name, exact: true }).click(); };
const sample = (page: Page) => page.getByRole("textbox", { name: "Sample data" });
async function setSample(page: Page, data: unknown) {
  await openTab(page, "left", "Data");
  await sample(page).fill(JSON.stringify(data));
  await sample(page).blur();
}
const preview = async (page: Page) => {
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  return page.frameLocator('iframe[title="report-preview"]');
};
async function exportPdf(page: Page) {
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export", exact: true }).click()]);
  return (await readFile((await download.path())!)).toString("latin1");
}
const undo = async (page: Page) => { await page.locator(".rs-canvas").focus(); await page.keyboard.press("ControlOrMeta+z"); };

test("a picture from the data comes from the sample, and the report file does not hold it", async ({ page }) => {
  const save = await openBlank(page, "branch");
  await setSample(page, { branch: { name: "Jakarta" } });
  await add(page, "Picture from data");
  const image = page.locator(".rs-el-image"), content = await openSection(page, "Content and data");
  const field = content.getByLabel("Picture from data");
  await field.fill("branch.signature");
  await expect(image).toHaveText("branch.signature");

  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), content.getByRole("button", { name: "Choose sample picture" }).click()]);
  await chooser.setFiles({ name: "signature.png", mimeType: "image/png", buffer: Buffer.from(RED, "base64") });
  await expect(image.locator("img")).toHaveAttribute("src", `data:image/png;base64,${RED}`);
  await expect(page.locator(".rs-status")).toContainText("in the sample data as branch.signature");
  await openTab(page, "left", "Data");
  expect(JSON.parse(await sample(page).inputValue())).toEqual({ branch: { name: "Jakarta", signature: `data:image/png;base64,${RED}` } });

  const { text, items } = await save();
  expect(text).not.toContain(RED.slice(0, 20));
  expect(items[0]).toMatchObject({ type: "image", bindings: { path: "branch.signature" } });
  expect(await exportPdf(page)).toContain("/Im1 Do");

  // A field with a picture is offered, and plain base64 is a picture too.
  await setSample(page, { branch: { name: "Bandung", signature: RED, logo: "" } });
  await image.click();
  await expect(content.getByLabel("Choose a sample field").locator("option")).toHaveText(["—", "branch.signature"]);
  await expect(image.locator("img")).toBeVisible();
  // Another branch without a signature prints nothing, and the export says so.
  await setSample(page, { branch: { name: "Medan" } });
  await expect(image.locator("img")).toHaveCount(0);
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Review export warnings" })).toContainText("branch.signature has no PNG, JPEG or WebP picture");
  await page.keyboard.press("Escape");
  await expect((await preview(page)).locator(".el-image")).toHaveCount(1);
  await expect((await preview(page)).locator(".el-image img")).toHaveCount(0);

  // Without a field it is an ordinary picture again.
  await page.getByRole("button", { name: "Design", exact: true }).click();
  await image.click();
  await field.fill("");
  await expect(content.getByRole("button", { name: "Choose image", exact: true })).toBeVisible();
});

test("a watermark covers every page and is changed in the page settings", async ({ page }) => {
  const save = await openBlank(page, "copy");
  await add(page, "Watermark");
  const mark = page.locator(".rs-watermark"), section = await openSection(page, "Watermark");
  await expect(mark).toHaveText("DRAFT");
  await section.getByLabel("Watermark text").fill("COPY");
  await page.keyboard.press("Enter");
  await expect(mark).toHaveText("COPY");
  await section.getByLabel("Direction").selectOption("horizontal");
  await expect(mark).toHaveAttribute("style", /rotate\(0deg\)/);
  // It does not get in the way of the objects under it.
  const box = (await mark.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(mark).toHaveText("COPY");

  expect((await save()).report.watermark).toEqual({ text: "COPY", direction: "horizontal" });
  expect(await exportPdf(page)).toContain("(COPY) Tj");
  const shown = (await preview(page)).locator(".watermark");
  await expect(shown).toHaveText("COPY");
  await expect(shown).toHaveCSS("mix-blend-mode", "multiply");
  await page.getByRole("button", { name: "Design", exact: true }).click();
  await undo(page);
  await expect(mark).toHaveAttribute("style", /rotate\(-45deg\)/);
  await (await openSection(page, "Watermark")).getByLabel("Watermark text").fill("");
  await page.keyboard.press("Enter");
  await expect(mark).toHaveCount(0);
  expect((await save()).report.watermark).toBeUndefined();
});

test("a print date and an amount in words show their result on the canvas", async ({ page }) => {
  const save = await openBlank(page, "receipt");
  await setSample(page, { invoice: { number: "INV-1", total: 1500000, paid: "250000.50" } });
  await add(page, "Amount in words");
  const words = page.locator(".rs-el-field").first(), content = await openSection(page, "Content and data");
  await expect(words).toHaveText("Satu juta lima ratus ribu rupiah");
  await expect(content.getByLabel("Binding path")).toHaveCount(0);
  await expect(content.getByLabel("Choose a sample field").locator("option")).toHaveText(["—", "invoice.total", "invoice.paid"]);
  // A formula is applied when it is complete, not at every letter.
  await content.getByLabel("Amount", { exact: true }).fill("SUM(invoice.total) + 1");
  await expect(words).toHaveText("Satu juta lima ratus ribu rupiah");
  await page.keyboard.press("Enter");
  await expect(words).toHaveText("Satu juta lima ratus ribu satu rupiah");
  await content.getByLabel("Choose a sample field").selectOption("invoice.paid");
  await expect(words).toHaveText("Dua ratus lima puluh ribu rupiah lima puluh sen");
  await content.getByLabel("Currency word").fill("");
  await page.keyboard.press("Enter");
  await expect(words).toHaveText("Dua ratus lima puluh ribu koma lima");
  await undo(page);

  await add(page, "Print date");
  const date = page.locator(".rs-el-field").nth(1);
  const today = await page.evaluate(() => new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" }).format(new Date()));
  await expect(date).toHaveText(today);
  await content.getByLabel("Date format").selectOption("full");
  await expect(date).toHaveText(new RegExp(`^\\w+, ${today}$`));

  expect((await save()).items.map((item) => item.props.expression)).toEqual(['TERBILANG(invoice.paid, "rupiah")', 'FORMAT_DATE(TODAY(), "full")']);
  const printed = (await preview(page)).locator(".el-field .el-value");
  await expect(printed.first()).toHaveText("Dua ratus lima puluh ribu rupiah lima puluh sen");
  await expect(printed.nth(1)).toHaveText(new RegExp(`^\\w+, ${today}$`));
});

test("a chart starts with typed values and can take its rows from the data", async ({ page }) => {
  const save = await openBlank(page, "sales");
  await add(page, "Chart");
  const chart = page.locator(".rs-el-chart"), content = await openSection(page, "Content and data");
  const drawing = async () => decodeURIComponent((await chart.locator("img").getAttribute("src"))!);
  expect(await drawing()).toContain(">Chart title</text>");
  await expect.poll(() => chart.locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await content.getByLabel("Category 1").fill("Jakarta");
  await page.keyboard.press("Enter");
  await content.getByLabel("Value 1").fill("75");
  await page.keyboard.press("Enter");
  await content.getByRole("button", { name: "Remove row 3" }).click();
  await content.getByLabel("Chart type").selectOption("pie");
  expect(await drawing()).toMatch(/>Jakarta<\/text>.*>60%<\/text>.*>B<\/text>.*>40%<\/text>/);
  await content.getByLabel("Chart title").fill("Sales");
  expect((await save()).items[0]!.props).toMatchObject({ chartType: "pie", title: "Sales", labels: ["Jakarta", "B"], values: [75, 50] });

  await setSample(page, { summary: { total: 3 }, monthly: [{ id: 1, month: "October", volume: "7.5" }, { id: 2, month: "November", volume: 9 }] });
  await chart.click();
  await content.getByLabel("Chart type").selectOption("line");
  await content.getByRole("combobox", { name: "Data", exact: true }).selectOption("monthly");
  await expect(content.getByRole("combobox", { name: "Category", exact: true })).toHaveValue("month");
  await content.getByRole("combobox", { name: "Value", exact: true }).selectOption("volume");
  expect(await drawing()).toMatch(/>October<\/text>.*>November<\/text>/);
  const pdf = await exportPdf(page);
  expect(pdf).toContain("(October)");
  expect(pdf).toContain("(Sales)");
  await expect((await preview(page)).locator(".el-chart svg")).toContainText("November");
  await page.getByRole("button", { name: "Design", exact: true }).click();
  // Without its data the chart does not show the typed values as if they were results.
  await setSample(page, {});
  await expect(chart).toHaveText("monthly");
  expect((await save()).items[0]).toMatchObject({ bindings: { path: "monthly" }, props: { categoryKey: "month", valueKey: "volume" } });
});
