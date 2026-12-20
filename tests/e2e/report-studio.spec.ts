import { test, expect } from "./studio-fixture.js";
import { cp, copyFile, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/pick-directory", (route) => route.fulfill({ json: { path: "", unavailable: false } }));
  await page.addInitScript(() => {
    if (window.top !== window) return;
    localStorage.setItem("uiux-language", "en");
    localStorage.setItem("uiux-theme", "light");
  });
});

async function openYrfFile(page: import("@playwright/test").Page, file: string) {
  const origin = new URL(page.url()).origin;
  const session = (await (await page.request.get("/api/session")).json()) as { token: string };
  const response = await page.request.post("/api/reports/root", {
    headers: { origin, "x-uiux-token": session.token },
    data: { path: path.dirname(file) },
  });
  expect(response.ok()).toBe(true);
  const reportButton = page.getByRole("button", { name: /Report Studio/ });
  if (await reportButton.isVisible().catch(() => false)) await reportButton.click();
  await page.locator(".rs-bar").waitFor();
  const startDialog = page.getByRole("dialog", { name: "How do you want to start?" });
  if (await startDialog.isVisible().catch(() => false)) {
    await startDialog.getByRole("button", { name: /Open existing report/i }).click();
  }
  const entry = page.locator(".rs-files button").filter({ hasText: path.basename(file) }).first();
  await expect(entry).toBeVisible({ timeout: 15_000 });
  await entry.click();
  await expect(page.locator(".yrf")).toBeVisible({ timeout: 15_000 });
}

async function setReportFolder(page: import("@playwright/test").Page, folder: string, flow: "create" | "open" = "create") {
  await page.locator(".rs-bar").waitFor();
  const startDialog = page.getByRole("dialog", { name: "How do you want to start?" });
  if (await startDialog.isVisible().catch(() => false)) {
    await startDialog.getByRole("button", { name: flow === "create" ? "Create new report" : "Open existing report" }).click();
  }
  const folderInput = page.getByPlaceholder("/path/to/reports");
  await folderInput.fill(folder);
  const useFolder = page.getByRole("button", { name: "Use folder" });
  await useFolder.click();
  await expect(folderInput).toHaveValue(await realpath(folder));
  await expect(useFolder).toBeDisabled();
}

async function pickReportAfterLaunch(page: import("@playwright/test").Page, name: RegExp) {
  await page.getByRole("dialog", { name: "How do you want to start?" }).getByRole("button", { name: "Open existing report" }).click();
  await page.getByRole("button", { name }).click();
}

async function selectYrfTreeObject(page: import("@playwright/test").Page, text: string, additive = false) {
  const object = page.locator(".yrf-tree button").filter({ hasText: text });
  const band = page.locator(".yrf-band-tree").filter({ has: page.locator("button").filter({ hasText: text }) });
  if (!(await band.evaluate((element) => (element as HTMLDetailsElement).open))) await band.locator("summary").click();
  await object.click(additive ? { modifiers: ["Shift"] } : {});
}

test("native layout lock and moving a group to another section survive Save", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-report-section-move-"));
  const file = path.join(folder, "layout.report.json");
  try {
    const document = JSON.parse(await readFile(path.resolve("fixtures/reports/synthetic/invoice.report.json"), "utf8"));
    document.bands = [
      { id: "source", kind: "reportTitle", label: "Source section", height: 30, elements: [
        { id: "first-note", type: "text", box: { x: 8, y: 4, width: 54, height: 7 }, props: { text: "First note" } },
        { id: "second-note", type: "text", box: { x: 8, y: 14, width: 54, height: 7 }, props: { text: "Second note" } },
      ] },
      { id: "target", kind: "detail", label: "Target section", height: 30, elements: [] },
    ];
    await writeFile(file, JSON.stringify(document));
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await setReportFolder(page, folder, "open");
    await page.locator(".rs-files button").filter({ hasText: "layout.report.json" }).click();
    const first = page.locator('[data-id="first-note"]');
    const second = page.locator('[data-id="second-note"]');
    await first.click();
    const lock = page.getByRole("checkbox", { name: "Lock position and size" });
    const section = page.getByRole("combobox", { name: "Move to section" });
    await lock.check();
    await expect(page.locator(".rs-handle")).toHaveCount(0);
    await expect(section).toHaveCount(0);
    const dragWithTouch = async () => {
      const box = (await first.boundingBox())!;
      const x = box.x + 8, y = box.y + 8;
      const device = await page.context().newCDPSession(page);
      try {
        await device.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
        await device.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
        await device.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + 32, y }] });
        await device.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      } finally {
        await device.send("Emulation.setTouchEmulationEnabled", { enabled: false });
        await device.detach();
      }
    };
    const firstX = (await first.boundingBox())!.x;
    await dragWithTouch();
    expect((await first.boundingBox())?.x).toBe(firstX);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect.poll(async () => JSON.parse(await readFile(file, "utf8")).bands[0].elements[0].props.layoutLocked).toBe(true);
    await lock.uncheck();
    await dragWithTouch();
    await expect.poll(async () => (await first.boundingBox())!.x).toBeGreaterThan(firstX + 15);
    await second.click({ modifiers: ["Shift"] });
    await page.getByRole("button", { name: "Group", exact: true }).click();
    await section.selectOption("target");
    await page.getByRole("button", { name: "Move selection", exact: true }).press("Enter");
    await expect(first).toBeVisible();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect.poll(async () => JSON.parse(await readFile(file, "utf8")).bands[1].elements.map((element: { id: string }) => element.id))
      .toEqual(["first-note", "second-note"]);
    const saved = JSON.parse(await readFile(file, "utf8"));
    expect(saved.bands[0].elements).toHaveLength(0);
    expect(saved.bands[1].elements[0].groupId).toBeTruthy();
    expect(saved.bands[1].elements[0].groupId).toBe(saved.bands[1].elements[1].groupId);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("a pen resize can be cancelled or undone without changing the saved report", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-report-pen-"));
  try {
    await createInvoice(page, folder);
    const file = path.join(folder, "invoice.report.json");
    const before = await readFile(file, "utf8");
    await page.locator('.rs-el[data-id="el-title"]').click();
    const handle = page.locator(".rs-handle.e");
    const width = () => page.locator('.rs-el[data-id="el-title"]').evaluate(el => el.getBoundingClientRect().width);
    const original = await width();
    const device = await page.context().newCDPSession(page);
    try {
      const resize = async (cancel: boolean) => {
        const position = (await handle.boundingBox())!;
        const x = position.x + position.width / 2, y = position.y + position.height / 2;
        await device.send("Input.dispatchMouseEvent", { type: "mousePressed", pointerType: "pen", button: "left", buttons: 1, x, y });
        await device.send("Input.dispatchMouseEvent", { type: "mouseMoved", pointerType: "pen", buttons: 1, x: x + 25, y });
        await expect.poll(width).toBeGreaterThan(original + 10);
        if (cancel) await page.keyboard.press("Escape");
        await device.send("Input.dispatchMouseEvent", { type: "mouseReleased", pointerType: "pen", button: "left", buttons: 0, x: x + 25, y });
      };
      await resize(true);
      await expect.poll(width).toBe(original);
      await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeDisabled();
      await resize(false);
      await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeEnabled();
      await page.getByRole("button", { name: "Undo", exact: true }).click();
      await expect.poll(width).toBe(original);
      expect(await readFile(file, "utf8")).toBe(before);
    } finally { await device.detach(); }
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test("Report Studio creates, edits, saves and previews a native report", async ({
  page,
}) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-reports-"));
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();

    await expect(page.locator(".rs-brand strong")).toHaveText("Report Studio");
    await setReportFolder(page, folder);

    await page.getByRole("button", { name: "Create report" }).click();
    const title = page.getByRole("textbox", { name: "Report title" });
    await expect(title).toHaveValue("Invoice / Faktur");
    expect(await readFile(path.join(folder, "invoice.report.json"), "utf8")).toContain('"kind": "react-uiux-report"');
    await expect(page.locator(".rs-band").first()).toHaveClass(/rs-band-pageHeader/);
    await expect(page.locator(".rs-band").last()).toHaveClass(/rs-band-pageFooter/);
    await expect(page.locator(".rs-band").last()).toContainText("Page 1 of 1");

    await title.fill("Invoice November");
    await expect(page.getByText("Unsaved changes")).toBeVisible();

    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();

    const onDisk = await readFile(
      path.join(folder, "invoice.report.json"),
      "utf8",
    );
    expect(onDisk).toContain('"title": "Invoice November"');
    expect(onDisk).toContain('"kind": "react-uiux-report"');
    expect((JSON.parse(onDisk) as { bands: Array<{ kind: string }> }).bands.map((band) => band.kind))
      .toEqual(["reportTitle", "pageHeader", "detail", "summary", "pageFooter"]);

    await page.getByRole("button", { name: "Preview" }).click();
    await expect(page.getByText("Rendered by the native print engine using the report's preview data.")).toBeVisible();
    const frame = page.frameLocator("iframe");
    await expect(frame.locator("body")).toContainText("INVOICE");
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("report guide and structure groups work in native and YRF workspaces", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-report-help-"));
  const file = path.join(folder, "sample.yrf");
  await copyFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), file);
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Create new report" }).click();
    await page.getByRole("button", { name: "Report guide" }).click();
    await expect(page.getByRole("dialog", { name: "Report guide" })).toContainText("Sample data");
    await expect(page.getByRole("dialog", { name: "Report guide" }).locator('a[href$=".md"]')).toHaveCount(0);
    await page.getByRole("navigation", { name: "Guide topics" }).getByRole("button", { name: /Images and styling/ }).click();
    await expect(page.getByRole("dialog", { name: "Report guide" })).toContainText("choose an image file");
    await page.getByRole("dialog").getByRole("button", { name: "Next" }).click();
    await expect(page.getByRole("dialog", { name: "Report guide" })).toContainText("Import data");
    await page.setViewportSize({ width: 390, height: 740 });
    await expect(page.getByRole("dialog", { name: "Report guide" })).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Report guide" })).toContainText("Import data");
    await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
    await page.setViewportSize({ width: 1280, height: 800 });
    await setReportFolder(page, folder);
    await page.getByRole("button", { name: "Create report" }).click();
    const band = page.locator(".rs-tree > li > button").first();
    await expect(band).toBeVisible();
    const wasOpen = (await band.getAttribute("aria-expanded")) === "true";
    await band.click();
    await expect(band).toHaveAttribute("aria-expanded", String(!wasOpen));
    await band.click();
    await expect(band).toHaveAttribute("aria-expanded", String(wasOpen));
    await openYrfFile(page, file);
    await expect(page.locator(".yrf-band-tree").first()).toBeVisible();
    await expect.poll(() => page.locator(".yrf-band-tree[open]").count()).toBe(1);
    const index = await page.locator(".yrf-band-tree[open]").first().evaluate((element) => [...element.parentElement!.parentElement!.children].indexOf(element.parentElement!));
    const first = page.locator(".yrf-band-tree").nth(index);
    await first.locator("summary").click();
    await expect(first).not.toHaveAttribute("open", "");
    await first.locator("summary").click();
    await expect(first).toHaveAttribute("open", "");
    await page.getByRole("button", { name: "Report guide" }).click();
    await expect(page.getByRole("dialog", { name: "Report guide" })).toContainText("Save");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Report guide" })).toHaveCount(0);
  } finally {
    await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("Report Studio keeps unsupported formats out of the create flow", async ({
  page,
}) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-reports-"));
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await setReportFolder(page, folder);

    await page.getByLabel("File name").fill("legacy.yrf");
    await page.getByRole("button", { name: "Create report" }).click();
    await expect(page.locator(".rs-status")).toContainText(/Problems|Masalah/);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("inline text edit, drag and undo work on the canvas", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-edit-"));
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await setReportFolder(page, folder);
    await page.getByRole("button", { name: "Create report" }).click();

    const title = page.locator('.rs-el[data-id="el-title"]');
    await title.dblclick();
    const editor = page.locator(".rs-inline-edit");
    await editor.fill("INVOICE BARU");
    await editor.press("Escape");
    await expect(title).toContainText("INVOICE BARU");

    const before = await title.boundingBox();
    expect(before).not.toBeNull();
    await page.mouse.move(before!.x + 10, before!.y + 10);
    await page.mouse.down();
    await page.mouse.move(before!.x + 54, before!.y + 10, { steps: 6 });
    await page.mouse.up();
    const moved = await title.boundingBox();
    expect(moved!.x).toBeGreaterThan(before!.x + 20);

    const modifier = process.platform === "darwin" ? "Meta" : "Control";
    await page.keyboard.press(`${modifier}+z`);
    const restored = await title.boundingBox();
    expect(Math.abs(restored!.x - before!.x)).toBeLessThan(6);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("leaving with unsaved changes asks before discarding", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-guard-"));
  try {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await setReportFolder(page, folder);
    await page.getByRole("button", { name: "Create report" }).click();
    await page.getByRole("textbox", { name: "Report title" }).fill("Belum disimpan");

    await page.getByRole("button", { name: "Back to home" }).click();
    const dialog = page.getByRole("dialog", { name: "Unsaved changes" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("textbox", { name: "Report title" })).toHaveValue("Belum disimpan");

    await page.getByRole("button", { name: "Back to home" }).click();
    await page.getByRole("dialog", { name: "Unsaved changes" }).getByRole("button", { name: "Discard changes" }).click();
    await expect(page.getByRole("button", { name: /Report Studio/ })).toBeVisible();
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});


test("YRF Save updates the opened file for caption edits without making a copy", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrf-save-"));
  const file = path.join(folder, "sample.yrf");
  await copyFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), file);
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);
    await selectYrfTreeObject(page, "label · ph");
    await page.getByLabel("Caption").fill("First update");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText(/Original updated/)).toBeVisible();
    expect(await readFile(file, "utf8")).toContain("First update");
    await page.getByLabel("Caption").fill("Second update");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect.poll(() => readFile(file, "utf8")).toContain("Second update");
    expect((await readdir(folder)).filter((name) => name.endsWith(".yrf"))).toEqual(["sample.yrf"]);
    const external = (await readFile(file, "utf8")).replace("Second update", "External update");
    await writeFile(file, external);
    await page.getByLabel("Caption").fill("Draft after external edit");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.locator(".yrf-alert.bad")).toContainText("changed on disk");
    await expect(page.getByLabel("Caption")).toHaveValue("Draft after external edit");
    expect(await readFile(file, "utf8")).toBe(external);
  } finally { await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});

test("YRF inspector saves a caption patch to the opened original", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrf-"));
  const file = path.join(folder, "sample.yrf");
  await copyFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), file);
  const original = await readFile(file, "utf8");
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);

    await expect(page.getByText(/units are unverified/i)).toBeVisible();
    await selectYrfTreeObject(page, "label · ph");
    await page.getByLabel("Caption").fill("Kop Halaman Baru");

    await page.getByRole("button", { name: "Save", exact: true }).last().click();
    await expect(page.getByText(/Original updated/)).toBeVisible();
    const saved = await readFile(file, "utf8");
    expect(saved).toContain("Kop Halaman Baru");
    expect(await readdir(folder)).not.toContain("sample.edited.yrf");
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});


test("YRF creation needs an explicit acknowledgement and produces an inspectable file", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrf-create-"));
  const file = path.join(folder, "created.yrf");
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await setReportFolder(page, folder);
    await page.getByRole("button", { name: "Create experimental .yrf" }).click();
    await page.getByRole("button", { name: "+ New .yrf" }).click();
    await page.getByLabel("New .yrf path").fill(file);

    const create = page.getByRole("button", { name: "Create file" });
    await expect(create).toBeDisabled();
    await page.getByRole("checkbox").check();
    await create.click();

    await expect(page.getByText(/Created:/)).toBeVisible();
    await expect(page.getByText("pageHeader ·")).toBeVisible();
    const produced = await readFile(file, "utf8");
    expect(produced).toContain('"waiReportForm"');
    expect(produced).toContain('"layout"');
    await page.getByRole("button", { name: "Code", exact: true }).click();
    await expect(page.getByLabel("Code", { exact: true })).toHaveValue(produced);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});


test("report list opens native and yrf files without typing a file path", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-list-"));
  await copyFile(path.resolve("fixtures/reports/synthetic/invoice.report.json"), path.join(folder, "invoice.report.json"));
  await copyFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), path.join(folder, "sample.yrf"));
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await setReportFolder(page, folder, "open");

    await expect(page.getByRole("button", { name: /NATIVE.*invoice\.report\.json/ })).toBeVisible();
    const yrfRow = page.getByRole("button", { name: /YRF.*sample\.yrf/ });
    await expect(yrfRow).toBeVisible();

    await yrfRow.click();
    await expect(page.getByText("WaiReport (.yrf)").first()).toBeVisible();
    await expect(page.getByText(/units are unverified/i)).toBeVisible();
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});


test("project sidebar keeps report and history actions on the home screen", async ({ page }) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-project-report-"));
  await cp(path.resolve("fixtures/demo"), root, { recursive: true });
  try {
    await page.goto("/");
    const origin = new URL(page.url()).origin;
    const session = (await (await page.request.get("/api/session")).json()) as { token: string };
    await page.request.post("/api/reports/root", {
      headers: { origin, "x-uiux-token": session.token },
      data: { clear: true },
    });
    await page.getByRole("button", { name: /Open Existing Project/ }).click();
    await page.getByLabel("Project directory").fill(root);
    await page.getByRole("button", { name: "Analyze project" }).click();
    await page.getByRole("button", { name: "Start local preview" }).click();
    await expect(page.locator(".icon-rail")).toBeVisible({ timeout: 30_000 });
    await expect(page.locator(".rail-exit")).toHaveCount(1);

    await expect(page.locator(".icon-rail").getByRole("button", { name: "Report Studio" })).toHaveCount(0);
    await expect(page.locator(".icon-rail").getByRole("button", { name: "Change history" })).toHaveCount(0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("native Design and Code tabs keep the draft and selection, rejecting invalid JSON", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-code-"));
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await setReportFolder(page, folder);
    await page.getByRole("button", { name: "Create report" }).click();
    await expect(page.locator(".rs-page")).toBeVisible();

    const clipped = await page
      .locator('.rs-el[data-id="el-title"]')
      .evaluate((el) => el.scrollHeight > el.clientHeight + 1);
    expect(clipped, "title text must not be clipped after the pt→px fix").toBe(false);
    await expect(page.locator(".rs-status")).not.toContainText("Elements overflow their box");

    await page.locator('.rs-el[data-id="el-footer-note"]').click();
    await page.getByRole("button", { name: "Code", exact: true }).click();
    const source = page.getByRole("textbox", { name: "Code" });
    await expect(source).toBeFocused();
    expect(await source.evaluate(input => {
      const editor = input as HTMLTextAreaElement;
      return { atCaret: editor.value.slice(editor.selectionStart, editor.selectionStart + 70), scrolled: editor.scrollTop > 0 };
    })).toEqual({ atCaret: expect.stringMatching(/^\{\s*"id": "el-footer-note"/), scrolled: true });
    await expect(page.getByText(/Selected object · line \d+/)).toBeVisible();
    await page.getByRole("button", { name: "Design", exact: true }).click();
    await page.locator('.rs-el[data-id="el-title"]').click();
    await expect(page.locator('.rs-el[data-id="el-title"]')).toHaveCSS("cursor", "move");
    await expect(page.locator('.rs-el[data-id="el-title"]')).toHaveClass(/on/);

    await page.getByRole("button", { name: "Code", exact: true }).click();
    const editor = page.locator(".rs-code-area");
    await expect(editor).toContainText('"kind": "react-uiux-report"');
    await editor.fill("{ not json");
    await page.getByRole("button", { name: "Apply JSON" }).click();
    await expect(page.getByText(/Expected property name|Unexpected token/)).toBeVisible();

    await page.getByRole("button", { name: "Design", exact: true }).click();
    await expect(page.locator('.rs-el[data-id="el-title"]')).toHaveClass(/on/);
    await expect(page.getByRole("textbox", { name: "Report title" })).toHaveValue("Invoice / Faktur");

    await page.getByRole("button", { name: "Code", exact: true }).click();
    const document = JSON.parse(await readFile(path.join(folder, "invoice.report.json"), "utf8"));
    document.title = "Invoice dari Kode";
    await editor.fill(JSON.stringify(document, null, 2));
    await page.getByRole("button", { name: "Apply JSON" }).click();
    await expect(page.getByRole("textbox", { name: "Report title" })).toHaveValue("Invoice dari Kode");
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("YRF code tab is inert and read-only while design keeps its selection", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrf-code-"));
  const file = path.join(folder, "sample.yrf");
  await copyFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), file);
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);
    await selectYrfTreeObject(page, "label · pf");

    await page.getByRole("button", { name: "Code", exact: true }).click();
    const source = page.getByLabel("Code", { exact: true });
    await expect(source).toHaveValue(/"waiReportForm"/);
    await expect(source).toBeFocused();
    expect(await source.getAttribute("readonly")).not.toBeNull();
    expect(await source.evaluate(input => {
      const editor = input as HTMLTextAreaElement;
      return { atCaret: editor.value.slice(editor.selectionStart, editor.selectionStart + 100), scrolled: editor.scrollTop > 0 };
    })).toEqual({ atCaret: expect.stringMatching(/^\{\s*"type": "label",\s*"name": "pf"/), scrolled: true });
    await expect(page.getByText(/Selected object · line \d+/)).toBeVisible();

    await page.getByRole("button", { name: "Design (approximate)" }).click();
    await expect(page.locator(".yrf-tree").getByRole("button", { name: /^label · pf$/ })).toHaveClass(/on/);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});


async function createInvoice(page: import("@playwright/test").Page, folder: string) {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Report Studio/ }).click();
  await setReportFolder(page, folder);
  const create = page.getByRole("button", { name: "Create report", exact: true });
  await create.click();
  await expect(page.locator(".rs-page")).toBeVisible();
}

async function elementWidth(page: import("@playwright/test").Page, id: string) {
  return page.locator(`.rs-el[data-id="${id}"]`).evaluate((el) => parseFloat((el as HTMLElement).style.width));
}

test("resize handles resize, cancel cleanly, and undo restores", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-resize-"));
  try {
    await createInvoice(page, folder);
    await page.locator('.rs-el[data-id="el-title"]').click();
    const before = await elementWidth(page, "el-title");

    const se = page.locator('[data-handle="se"]');
    const handle = await se.boundingBox();
    expect(handle).not.toBeNull();
    await page.mouse.move(handle!.x + 4, handle!.y + 4);
    await page.mouse.down();
    await page.mouse.move(handle!.x + 64, handle!.y + 24, { steps: 6 });
    await page.mouse.up();
    const grown = await elementWidth(page, "el-title");
    expect(grown).toBeGreaterThan(before + 5);

    const modifier = process.platform === "darwin" ? "Meta" : "Control";
    await page.keyboard.press(`${modifier}+z`);
    expect(Math.abs((await elementWidth(page, "el-title")) - before)).toBeLessThan(2);

    const east = page.locator('[data-handle="e"]');
    const eastBox = await east.boundingBox();
    await page.mouse.move(eastBox!.x + 4, eastBox!.y + 4);
    await page.mouse.down();
    await page.mouse.move(eastBox!.x + 40, eastBox!.y + 4, { steps: 4 });
    await page.keyboard.press("Escape");
    await page.mouse.up();
    expect(Math.abs((await elementWidth(page, "el-title")) - before)).toBeLessThan(2);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("resize respects the left/top boundary and works when zoomed", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-zoom-"));
  try {
    await createInvoice(page, folder);
    await page.locator('input[type="range"]').evaluate((el) => {
      (el as HTMLInputElement).value = "1.25";
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await page.locator('.rs-el[data-id="el-title"]').click();

    const nw = page.locator('[data-handle="nw"]');
    const box = await nw.boundingBox();
    await page.mouse.move(box!.x + 4, box!.y + 4);
    await page.mouse.down();
    await page.mouse.move(box!.x - 400, box!.y - 400, { steps: 6 });
    await page.mouse.up();
    const style = await page
      .locator('.rs-el[data-id="el-title"]')
      .evaluate((el) => ({ left: parseFloat((el as HTMLElement).style.left), top: parseFloat((el as HTMLElement).style.top) }));
    expect(style.left).toBeGreaterThanOrEqual(0);
    expect(style.top).toBeGreaterThanOrEqual(0);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("palette adds elements by click and by drag onto a band", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-palette-"));
  try {
    await createInvoice(page, folder);
    const before = await page.locator(".rs-el").count();
    await page.getByRole("button", { name: "Add text" }).click();
    await expect(page.locator(".rs-el")).toHaveCount(before + 1);

    const box = page.getByRole("button", { name: "Add box" });
    await box.dragTo(page.locator(".rs-band").first(), { targetPosition: { x: 60, y: 30 } });
    await expect(page.locator(".rs-el")).toHaveCount(before + 2);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("all eight handles resize and keyboard resize works", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-handles-"));
  try {
    await createInvoice(page, folder);
    await page.locator('.rs-el[data-id="el-title"]').click();

    const readBox = () =>
      page.locator('.rs-el[data-id="el-title"]').evaluate((el) => {
        const style = (el as HTMLElement).style;
        return {
          x: parseFloat(style.left),
          y: parseFloat(style.top),
          width: parseFloat(style.width),
          height: parseFloat(style.height),
        };
      });

    const modifier = process.platform === "darwin" ? "Meta" : "Control";
    for (const handle of ["nw", "n", "ne", "e", "se", "s", "sw", "w"]) {
      const before = await readBox();
      const target = page.locator(`[data-handle="${handle}"]`);
      const expectedCursor: Record<string, string> = { nw: "nwse-resize", n: "ns-resize", ne: "nesw-resize", e: "ew-resize", se: "nwse-resize", s: "ns-resize", sw: "nesw-resize", w: "ew-resize" };
      await expect(target).toHaveCSS("cursor", expectedCursor[handle]);
      const box = await target.boundingBox();
      expect(box, `handle ${handle} exists`).not.toBeNull();
      await page.mouse.move(box!.x + 4, box!.y + 4);
      await page.mouse.down();
      await page.mouse.move(box!.x + 20, box!.y + 20, { steps: 3 });
      await page.mouse.up();
      const after = await readBox();
      const changed =
        after.x !== before.x ||
        after.y !== before.y ||
        after.width !== before.width ||
        after.height !== before.height;
      expect(changed, `handle ${handle} changed the box`).toBe(true);
      await page.keyboard.press(`${modifier}+z`);
    }

    const beforeKeyboard = await readBox();
    await page.locator(".rs-canvas").focus();
    await page.keyboard.press("Alt+ArrowRight");
    await page.keyboard.press("Shift+Alt+ArrowDown");
    const afterKeyboard = await readBox();
    expect(afterKeyboard.width).toBeGreaterThan(beforeKeyboard.width);
    expect(afterKeyboard.height).toBeGreaterThan(beforeKeyboard.height);

    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});


test("image import, CSV sample data and style controls update the draft", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-phase4-"));
  const pngPath = path.join(folder, "dot.png");
  const csvPath = path.join(folder, "lines.csv");
  await writeFile(
    pngPath,
    Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    ),
  );
  await writeFile(
    csvPath,
    "description,quantity,unitPrice,amount\nJasa CSV,1,250000,250000\nDiskon,1,-50000,-50000\n",
  );
  try {
    await createInvoice(page, folder);
    const png = await page.evaluate(() => {
      const canvas = document.createElement("canvas"); canvas.width = 128; canvas.height = 128;
      const context = canvas.getContext("2d")!; const pixels = context.createImageData(128, 128);
      let seed = 1234567;
      for (let i = 0; i < pixels.data.length; i += 4) {
        for (let c = 0; c < 3; c++) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; pixels.data[i + c] = seed >>> 24; }
        pixels.data[i + 3] = 255;
      }
      context.putImageData(pixels, 0, 0);
      return canvas.toDataURL("image/png").split(",")[1]!;
    });
    await writeFile(pngPath, Buffer.from(png, "base64"));
    expect(Buffer.from(png, "base64").length).toBeGreaterThan(20000);

    await page.locator('.rs-el[data-id="el-logo"]').click();
    await page.locator('input[type=file][accept*="image"]').setInputFiles(pngPath);
    await expect(page.locator(".rs-image-thumb")).toBeVisible();
    await expect(page.locator('.rs-el[data-id="el-logo"] img')).toBeVisible();
    await page.getByLabel("Image fit").selectOption("cover");
    await expect(page.locator('.rs-el[data-id="el-logo"] img')).toHaveCSS("object-fit", "cover");
    await page.getByLabel("Image position horizontal (%)").fill("20");
    await page.getByLabel("Image position vertical (%)").fill("80");
    await expect(page.locator('.rs-el[data-id="el-logo"] img')).toHaveCSS("object-position", "20% 80%");
    const image = page.locator('.rs-el[data-id="el-logo"] img');
    const uploaded = await image.getAttribute("src");
    const pasted = await page.locator(".rs-canvas").evaluate(canvas => {
      const tile = document.createElement("canvas");
      tile.width = tile.height = 2;
      const ctx = tile.getContext("2d")!;
      ctx.fillStyle = "#123456";
      ctx.fillRect(0, 0, 2, 2);
      const source = tile.toDataURL("image/png");
      const bytes = Uint8Array.from(atob(source.split(",")[1]!), character => character.charCodeAt(0));
      const clipboardData = new DataTransfer();
      clipboardData.items.add(new File([bytes], "clip.png", { type: "image/png" }));
      canvas.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true }));
      return source;
    });
    await expect(image).toHaveAttribute("src", pasted);
    await expect(image).toHaveAttribute("alt", "dot.png");
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(image).toHaveAttribute("src", uploaded!);
    await page.locator(".rs-right").getByLabel("W", { exact: true }).fill("40");

    await page.getByRole("button", { name: "Import data (CSV/JSON)" }).click();
    await page.locator('input[type=file][accept*="csv"]').setInputFiles(csvPath);
    await expect(page.getByText(/Sample schema/)).toContainText("lines (2)");
    await expect(page.locator(".rs-table-row", { hasText: "Jasa CSV" })).toBeVisible();

    await page.getByRole("button", { name: "Preview" }).click();
    await expect(page.frameLocator("iframe").locator("body")).toContainText("Jasa CSV", {
      timeout: 10_000,
    });
    await expect(page.frameLocator("iframe").locator('img[alt="dot.png"]')).toHaveCSS("object-fit", "cover");
    await expect(page.frameLocator("iframe").locator('img[alt="dot.png"]')).toHaveCSS("object-position", "20% 80%");
    await page.getByRole("button", { name: "Design", exact: true }).click();

    await page.locator('.rs-el[data-id="el-title"]').click();
    await page.getByLabel("Font weight").selectOption("700");
    await page.getByRole("checkbox", { name: "Italic" }).check();
    await page.locator('input[type="color"]').last().fill("#112233");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();
    const saved = await readFile(path.join(folder, "invoice.report.json"), "utf8");
    expect(saved).toContain('"fontWeight": 700');
    expect(saved).toContain('"italic": true');
    expect(saved).toContain('"background": "#112233"');
    expect(saved).toContain('"src": "data:image/png;base64,');
    expect(saved).toContain('"fit": "cover"');
    expect(saved).toContain('"positionX": 20');
    expect(saved).toContain('"positionY": 80');
    const savedLogo = JSON.parse(saved).bands.flatMap((band: { elements: Array<{ id: string; box: { width: number } }> }) => band.elements).find((element: { id: string }) => element.id === "el-logo");
    expect(savedLogo.box.width).toBe(40);
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export", exact: true }).click();
    const download = await downloadPromise;
    const pdfPath = await download.path();
    expect(pdfPath).not.toBeNull();
    const pdf = (await readFile(pdfPath!)).toString("latin1");
    expect(pdf).toContain("/Subtype /Image");
    expect(pdf).toContain("/Im1 Do");
    const jpeg = await page.evaluate(() => {
      const canvas = document.createElement("canvas"); canvas.width = 8; canvas.height = 8;
      const context = canvas.getContext("2d")!; context.fillStyle = "#ff3300"; context.fillRect(0, 0, 8, 8);
      return canvas.toDataURL("image/jpeg").split(",")[1]!;
    });
    await page.locator('.rs-el[data-id="el-logo"]').click();
    await page.locator('input[type=file][accept*="image"]').setInputFiles({ name: "logo.jpg", mimeType: "image/jpeg", buffer: Buffer.from(jpeg, "base64") });
    await expect(page.locator('.rs-el[data-id="el-logo"] img')).toHaveAttribute("alt", "logo.jpg");
    const jpegDownloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export", exact: true }).click();
    const jpegPdfPath = await (await jpegDownloadPromise).path();
    expect((await readFile(jpegPdfPath!)).toString("latin1")).toContain("/DCTDecode");
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});


test("report capabilities distinguish native and unsupported adapters", async ({ request }) => {
  const { token } = await (await request.get("/api/session")).json();
  const response = await request.get("/api/reports/state", { headers: { "x-uiux-token": token } });
  expect(response.ok()).toBe(true);
  const { formats } = await response.json();
  expect(formats.find((format: any) => format.extensions.includes(".report.json")).operations.edit).toBe("editable");
  expect(formats.find((format: any) => format.extensions.includes(".jrxml")).operations.edit).toBe("unsupported");
});

test("JSON data import is labelled data-only and reaches the table", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-json-data-"));
  const jsonPath = path.join(folder, "lines.json");
  await writeFile(
    jsonPath,
    JSON.stringify({
      lines: [{ description: "Jasa JSON", quantity: 2, unitPrice: 75000, amount: 150000 }],
    }),
  );
  try {
    await createInvoice(page, folder);
    await page.getByRole("button", { name: "Import data (CSV/JSON)" }).click();
    await page.locator('input[type=file][accept*="csv"]').setInputFiles(jsonPath);

    await expect(page.getByText(/Data imported into lines/)).toBeVisible();
    await expect(page.getByText(/data only, not a design import/)).toBeVisible();
    await expect(page.locator(".rs-table-row", { hasText: "Jasa JSON" })).toBeVisible();
    await expect(page.getByText(/Sample schema/)).toContainText("lines (1)");
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});


test("invalid sample data blocks preview and export instead of producing empty output", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-invalid-data-"));
  try {
    await createInvoice(page, folder);
    await page.locator(".rs-data").fill("{ broken json");
    await page.getByRole("button", { name: "Export" }).click();
    await expect(page.getByText(/Fix the sample data before previewing or exporting/)).toBeVisible();
    await page.getByRole("button", { name: "Preview" }).click();
    await expect(page.getByText(/Fix the sample data/)).toBeVisible();
    await expect(page.locator("iframe")).toHaveCount(0);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("importing data merges datasets and nested reports open from the list", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-merge-"));
  await mkdir(path.join(folder, "sub"), { recursive: true });
  await copyFile(
    path.resolve("fixtures/reports/synthetic/invoice.report.json"),
    path.join(folder, "sub", "nested.report.json"),
  );
  const csvPath = path.join(folder, "lines.csv");
  const jsonPath = path.join(folder, "invoice.json");
  await writeFile(csvPath, "description,quantity,unitPrice,amount\nBaris,1,1000,1000\n");
  await writeFile(jsonPath, JSON.stringify({ invoice: { number: "INV-9", total: 1000 } }));
  try {
    await createInvoice(page, folder);
    await page.getByRole("button", { name: "Import data (CSV/JSON)" }).click();
    await page.locator('input[type=file][accept*="csv"]').setInputFiles(csvPath);
    await expect(page.getByText(/Sample schema/)).toContainText("lines (1)");

    await page.getByRole("button", { name: "Import data (CSV/JSON)" }).click();
    await page.locator('input[type=file][accept*="csv"]').setInputFiles(jsonPath);
    const schema = page.getByText(/Sample schema/);
    await expect(schema).toContainText("lines (1)");
    await expect(schema).toContainText("invoice");

    await page.getByRole("button", { name: /NATIVE.*sub\/nested\.report\.json/ }).click();
    await expect(page.getByRole("textbox", { name: "Report title" })).toHaveValue("Invoice / Faktur");
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("unsaved draft blocks opening another report from the list", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-listguard-"));
  try {
    await createInvoice(page, folder);
    await page.getByRole("textbox", { name: "Report title" }).fill("Belum disimpan");
    await page.getByRole("button", { name: /NATIVE.*invoice\.report\.json/ }).click();
    const dialog = page.getByRole("dialog", { name: "Unsaved changes" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("textbox", { name: "Report title" })).toHaveValue("Belum disimpan");
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("repeated YRF Save continues editing the opened original", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrfcopy-"));
  const file = path.join(folder, "sample.yrf");
  await copyFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), file);
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);
    await selectYrfTreeObject(page, "label · ph");

    await page.getByLabel("Caption").fill("Satu");
    await page.getByRole("button", { name: "Save", exact: true }).last().click();
    const savedMessage = page.getByText(/Original updated/).last();
    await expect(savedMessage).toBeVisible();
    expect(await readFile(file, "utf8")).toContain("Satu");

    await selectYrfTreeObject(page, "label · ph");
    await page.getByLabel("Caption").fill("Dua");
    await page.getByRole("button", { name: "Save", exact: true }).last().click();
    await expect(savedMessage).toBeVisible();
    const savedPath = (await savedMessage.textContent())?.split(":").slice(1).join(":").trim();
    expect(savedPath).toBeTruthy();
    const second = await readFile(savedPath!, "utf8");
    expect(second).toContain("Dua");
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("Code draft survives tab switches and must be applied before saving", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-codedraft-"));
  try {
    await createInvoice(page, folder);
    await page.getByRole("button", { name: "Code", exact: true }).click();
    const editor = page.locator(".rs-code-area");
    await editor.fill("// draf belum diterapkan");
    await page.getByRole("button", { name: "Design", exact: true }).click();
    await page.getByRole("button", { name: "Code", exact: true }).click();
    await expect(editor).toHaveValue("// draf belum diterapkan");

    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText(/Apply or discard the Code draft before saving/)).toBeVisible();
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});


test("landing offers open or create and the report list is searchable with a small badge", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-p0-"));
  await copyFile(path.resolve("fixtures/reports/synthetic/invoice.report.json"), path.join(folder, "invoice.report.json"));
  await copyFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), path.join(folder, "sample.yrf"));
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await expect(page.getByRole("dialog", { name: "How do you want to start?" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Open existing report/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Create new report/ })).toBeVisible();
    expect(await readdir(folder)).toEqual(expect.arrayContaining(["invoice.report.json", "sample.yrf"]));
    expect((await readdir(folder)).sort()).toEqual(["invoice.report.json", "sample.yrf"]);

    await setReportFolder(page, folder, "open");
    await expect(page.getByText(/2 report\(s\) found/)).toBeVisible();

    const badge = page.locator(".rs-badge").first();
    const box = await badge.boundingBox();
    expect(box!.width).toBeLessThan(80);
    expect(box!.height).toBeLessThan(30);

    await page.getByLabel("Search reports").fill("sample");
    await expect(page.getByText(/1 report\(s\) found/)).toBeVisible();
    await expect(page.getByRole("button", { name: /YRF.*sample\.yrf/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /NATIVE.*invoice\.report\.json/ })).toHaveCount(0);

    await page.getByLabel("Search reports").fill("");
    await page.getByRole("button", { name: "Refresh" }).click();
    await expect(page.getByText(/2 report\(s\) found/)).toBeVisible();

    await page.getByRole("button", { name: /NATIVE.*invoice\.report\.json/ }).click();
    await expect(page.getByRole("textbox", { name: "Report title" })).toHaveValue("Invoice / Faktur");
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("create flow reveals templates only after choosing it and writes nothing before Create", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-createflow-"));
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await expect(page.getByRole("heading", { name: "Templates" })).toHaveCount(0);
    await page.getByRole("dialog").getByRole("button", { name: "Create new report" }).click();
    await page.getByPlaceholder("/path/to/reports").fill(folder);
    await page.getByRole("button", { name: "Use folder" }).click();
    await expect(page.getByRole("heading", { name: "Templates" })).toBeVisible();
    expect(await readdir(folder)).toEqual([]);
    await page.getByRole("button", { name: "Create report" }).click();
    await expect(page.locator(".rs-page")).toBeVisible();
    expect((await readdir(folder)).sort()).toEqual(["invoice.report.json"]);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});


test("palette adds field, table and form and the result persists after reopen", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-palette2-"));
  try {
    await createInvoice(page, folder);
    const before = await page.locator(".rs-el").count();
    await page.getByRole("button", { name: "Field", exact: true }).click();
    await expect(page.locator(".rs-el")).toHaveCount(before + 1);
    await page.getByRole("button", { name: "Table", exact: true }).click();
    await expect(page.locator(".rs-el")).toHaveCount(before + 2);
    await page.getByRole("button", { name: "Form", exact: true }).click();
    await expect(page.locator(".rs-el")).toHaveCount(before + 4);

    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();

    await page.reload();
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await pickReportAfterLaunch(page, /NATIVE.*invoice\.report\.json/);
    await expect(page.locator(".rs-el")).toHaveCount(before + 4);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("box fill and border color appear in the design canvas", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-report-colors-"));
  try {
    await createInvoice(page, folder);
    await page.getByRole("button", { name: "Add box", exact: true }).click();
    await page.getByLabel("Background", { exact: true }).fill("#aabbcc");
    await page.getByLabel("Border color", { exact: true }).fill("#123456");
    const box = page.locator(".rs-el-rect.on");
    await expect(box).toHaveCSS("background-color", "rgb(170, 187, 204)");
    await expect(box).toHaveCSS("border-top-color", "rgb(18, 52, 86)");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();
    const saved = JSON.parse(await readFile(path.join(folder, "invoice.report.json"), "utf8"));
    const stored = saved.bands.flatMap((band: any) => band.elements).find((element: any) => element.type === "rect" && element.props.borderColor === "#123456");
    expect(stored.props.background).toBe("#aabbcc");
    expect(stored.props.borderWidth).toBeGreaterThan(0);
  } finally { await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});

test("A4 workspace zoom, grid and ruler are visual-only", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-report-ruler-"));
  try {
    await createInvoice(page, folder);
    const paper = page.locator(".rs-page");
    await expect(page.locator(".rs-toolbar")).toContainText("A4 · 210 × 297 mm");
    const initial = await paper.evaluate((element) => element.getBoundingClientRect().width);
    await page.getByRole("button", { name: "Zoom in", exact: true }).click();
    expect(await paper.evaluate((element) => element.getBoundingClientRect().width)).toBeGreaterThan(initial);
    await page.getByRole("button", { name: "Zoom out", exact: true }).click();
    await expect.poll(() => paper.evaluate((element) => element.getBoundingClientRect().width)).toBeCloseTo(initial, 0);
    await page.getByRole("button", { name: "Grid", exact: true }).click();
    await expect(paper).toHaveCSS("background-image", /linear-gradient/);
    await page.getByRole("button", { name: "Ruler", exact: true }).click();
    await expect(paper.locator(".report-rulers")).toBeAttached();
    await page.getByRole("button", { name: "Grid", exact: true }).click();
    await expect(paper).toHaveCSS("background-image", "none");
    const original = await readFile(path.join(folder, "invoice.report.json"), "utf8");
    for (let step = 0; step < 5; step++) await page.getByRole("button", { name: "Zoom in", exact: true }).click();
    expect(await paper.evaluate((element) => element.getBoundingClientRect().width)).toBeGreaterThan(initial);
    for (let step = 0; step < 10; step++) await page.getByRole("button", { name: "Zoom out", exact: true }).click();
    expect(await paper.evaluate((element) => element.getBoundingClientRect().width)).toBeLessThan(initial);
    for (let step = 0; step < 5; step++) await page.getByRole("button", { name: "Zoom in", exact: true }).click();
    await expect.poll(() => paper.evaluate((element) => element.getBoundingClientRect().width)).toBeCloseTo(initial, 0);
    expect(await readFile(path.join(folder, "invoice.report.json"), "utf8")).toBe(original);
  } finally { await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});

test("fresh invoice fields fit their boxes in the design canvas", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-invoice-fit-"));
  try {
    await createInvoice(page, folder);
    for (const id of ["el-invoice-number", "el-issued", "el-subtotal", "el-tax"]) {
      const box = page.locator(`.rs-el[data-id="${id}"]`);
      await expect(box).toBeVisible();
      expect(await box.evaluate((element) => element.scrollHeight <= element.clientHeight + 1), id).toBe(true);
    }
    for (const [upper, lower] of [["el-invoice-number", "el-issued"], ["el-subtotal", "el-tax"], ["el-tax", "el-total"]]) {
      const first = await page.locator(`.rs-el[data-id="${upper}"]`).boundingBox();
      const second = await page.locator(`.rs-el[data-id="${lower}"]`).boundingBox();
      expect(first && second && first.y + first.height <= second.y + 1, `${upper} overlaps ${lower}`).toBe(true);
    }
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    for (const id of ["el-invoice-number", "el-issued", "el-subtotal", "el-tax"]) {
      const field = page.frameLocator("iframe").locator(`[data-id="${id}"]`).first();
      await expect(field).toBeVisible();
      expect(await field.evaluate((element) => element.scrollHeight <= element.clientHeight + 1), `Preview ${id}`).toBe(true);
    }
  } finally { await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});

test("table column configuration and dataset binding survive save and reopen", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-table-columns-"));
  try {
    await createInvoice(page, folder);
    await page.getByRole("button", { name: "Table", exact: true }).click();
    const panel = page.locator(".rs-table-columns");
    await panel.getByLabel("Data field 1").fill("description");
    await panel.getByLabel("Column heading 1").fill("Description");
    await panel.getByLabel("Header group (optional) 1").fill("Details");
    await panel.getByLabel("Header group (optional) 2").fill("Details");
    await panel.getByLabel("Column width 1").fill("80");
    await panel.getByLabel("Header background").fill("#334455");
    await panel.getByLabel("Table border color").fill("#123456");
    await expect(page.locator(".rs-el.on .rs-table-row.header").last()).toHaveCSS("background-color", "rgb(51, 68, 85)");
    await expect(page.locator(".rs-el.on .rs-table-row.header").last().locator("span").first()).toHaveCSS("border-top-color", "rgb(18, 52, 86)");
    await panel.getByLabel("Number format 2").selectOption("currency");
    await panel.getByRole("button", { name: "Add column" }).click();
    await panel.getByLabel("Column heading 3").fill("Total");
    await panel.getByRole("button", { name: "Remove column 3" }).click();
    await panel.getByRole("button", { name: "Add row", exact: true }).click();
    await panel.getByLabel("Static rows (when no binding path) 1 description").fill("Synthetic item");
    await panel.getByLabel("Binding path", { exact: true }).fill("lines");
    await panel.getByLabel("Conditional table rows Condition expression").fill("row.amount < 0");
    await panel.getByLabel("Conditional table rows Conditional fill color").fill("#aabbcc");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();
    const saved = JSON.parse(await readFile(path.join(folder, "invoice.report.json"), "utf8"));
    const table = saved.bands.flatMap((band: any) => band.elements).find((element: any) => element.type === "table" && element.props.columns?.[0]?.label === "Description");
    expect(table.bindings.path).toBe("lines");
    expect(table.props.columns).toHaveLength(2);
    expect(table.props.columns[0]).toMatchObject({ key: "description", label: "Description", width: 80 });
    expect(table.props.columns[1].format).toBe("currency");
    expect(table.props.columns[0].headerGroup).toBe("Details");
    expect(table.props.staticRows[0].description).toBe("Synthetic item");
    expect(table.props.rowCondition).toMatchObject({ when: "row.amount < 0", background: "#aabbcc" });
    await page.reload();
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await pickReportAfterLaunch(page, /NATIVE.*invoice\.report\.json/);
    await expect(page.locator(".rs-table-row.header", { hasText: "Description" })).toBeVisible();
    await page.locator(".rs-data").fill('{"lines":[{"description":"Negative row","amount":-1}]}');
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    await expect(page.frameLocator("iframe").locator('th[colspan="2"]', { hasText: "Details" })).toBeVisible();
    await expect(page.frameLocator("iframe").locator("td", { hasText: "Negative row" }).first()).toHaveCSS("background-color", "rgb(170, 187, 204)");
  } finally { await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});

test("advanced table headings, merges and multiple rules persist and appear in preview", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-table-advanced-"));
  try {
    await createInvoice(page, folder);
    await page.getByRole("button", { name: "Table", exact: true }).click();
    const panel = page.locator(".rs-table-columns");
    await panel.getByLabel("Binding path", { exact: true }).fill("lines");
    await panel.getByLabel("Data field 1").fill("description");
    await panel.getByRole("button", { name: "Edit header rows" }).click();
    await panel.getByLabel("Header 1.1", { exact: true }).fill("Group");
    await panel.getByLabel("Column span 1.1").fill("2");
    await panel.getByRole("button", { name: "Remove header cell 1.2" }).click();
    await panel.getByRole("button", { name: "Add header row" }).click();
    await panel.getByRole("button", { name: "Add merge", exact: true }).click();
    await panel.getByLabel("Columns spanned 1").fill("2");
    await panel.getByLabel("Conditional table rows Condition expression").fill("row.amount < 0");
    await panel.getByRole("button", { name: "Add row rule" }).click();
    await panel.getByLabel("Condition expression 2").fill("row.amount > 0");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();
    const saved = JSON.parse(await readFile(path.join(folder, "invoice.report.json"), "utf8"));
    const table = saved.bands.flatMap((band: any) => band.elements).find((element: any) => element.type === "table" && element.props.headerRows);
    expect(table.props.headerRows).toHaveLength(2);
    expect(table.props.headerRows[0][0]).toMatchObject({ label: "Group", colSpan: 2 });
    expect(table.props.merges[0]).toMatchObject({ row: 0, col: 0, colSpan: 2 });
    expect(table.props.rowRules.map((rule: any) => rule.when)).toEqual(["row.amount < 0", "row.amount > 0"]);
    await page.reload();
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await pickReportAfterLaunch(page, /NATIVE.*invoice\.report\.json/);
    await page.locator(".rs-data").fill('{"lines":[{"description":"Merged value","amount":1}]}');
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    await expect(page.frameLocator("iframe").locator('th[colspan="2"]', { hasText: "Group" })).toBeVisible();
    await expect(page.frameLocator("iframe").locator('td[colspan="2"]', { hasText: "Merged value" })).toBeVisible();
  } finally { await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});

test("total builder creates a validated formula and previews the calculated total", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-total-builder-"));
  try {
    await createInvoice(page, folder);
    await page.locator(".rs-data").fill('{"lines":[{"amount":"10.10"},{"amount":"2.20"}]}');
    await page.getByRole("button", { name: "Field", exact: true }).click();
    const input = page.getByLabel("Dataset and field for total");
    await input.fill("lines.amount + 1");
    await expect(page.getByRole("button", { name: "Use total formula" })).toBeDisabled();
    await input.fill("lines.amount");
    await page.getByRole("button", { name: "Use total formula" }).click();
    await expect(page.getByLabel("Expression", { exact: true })).toHaveValue("FORMAT_NUMBER(SUM(lines.amount), 2)");
    await page.getByRole("button", { name: "Preview" }).click();
    await expect(page.frameLocator("iframe").locator("body")).toContainText("12.30");
  } finally { await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});

test("multi-page table preview keeps every row visible without overlapping bands", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-paged-table-"));
  try {
    await createInvoice(page, folder);
    await page.locator(".rs-data").fill(JSON.stringify({ lines: Array.from({ length: 90 }, (_, i) => ({ description: `Row ${i + 1}`, quantity: 1, unitPrice: 1, amount: 1 })) }));
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    const frame = page.frameLocator("iframe");
    await expect.poll(() => frame.locator(".report-page").count()).toBeGreaterThan(1);
    await expect(frame.locator(".el-table tbody tr")).toHaveCount(90);
    const invalid = await frame.locator(".el-table").evaluateAll((tables) => tables.flatMap((table) => {
      const box = table.getBoundingClientRect();
      return [...table.querySelectorAll("tbody tr")].filter((row) => row.getBoundingClientRect().bottom > box.bottom + 1).map(() => "clipped");
    }));
    expect(invalid).toEqual([]);
  } finally { await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});

test("conditional colors can be configured and rendered with sample data", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-report-condition-"));
  try {
    await createInvoice(page, folder);
    await page.locator(".rs-data").fill('{"invoice":{"total":150}}');
    await page.getByRole("button", { name: "Add text", exact: true }).click();
    await page.locator(".rs-right textarea").first().fill("Condition marker");
    await page.getByLabel("Condition expression").fill("invoice.total > 100");
    await page.getByLabel("Conditional fill color").fill("#aabbcc");
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    await expect(page.frameLocator("iframe").locator(".el-text", { hasText: "Condition marker" })).toHaveCSS("background-color", "rgb(170, 187, 204)");
  } finally { await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});

test("a narrative section flows over multiple report pages", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-report-narrative-"));
  try {
    await createInvoice(page, folder);
    await page.getByRole("button", { name: "Add flowing text section" }).click();
    const words = Array.from({ length: 800 }, (_, i) => `WORD${i.toString().padStart(4, "0")}`);
    await page.locator(".rs-right textarea").first().fill(words.join(" "));
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    const frame = page.frameLocator("iframe");
    await expect.poll(() => frame.locator(".report-page").count()).toBeGreaterThan(1);
    await expect(frame.locator('.el-text[data-id^="el-narrative-"]').first()).toBeVisible();
    const fragments = await frame.locator('.el-text[data-id^="el-narrative-"]').allTextContents();
    expect(fragments.join(" ").trim().split(/\s+/)).toEqual(words);
    const clipped = await frame.locator('.el-text[data-id^="el-narrative-"]').evaluateAll((elements) => elements.filter((element) => element.scrollHeight > element.clientHeight + 2).length);
    expect(clipped).toBe(0);
  } finally { await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});

test("narrow viewport can reopen the reports and properties panels", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-narrow-"));
  try {
    await page.setViewportSize({ width: 900, height: 900 });
    await createInvoice(page, folder);
    const left = page.locator(".rs-left");
    const right = page.locator(".rs-right");
    if (await left.isVisible().catch(() => false)) {
      await page.getByRole("button", { name: "Toggle reports panel" }).click();
    }
    await expect(left).toBeHidden();
    await page.getByRole("button", { name: "Toggle reports panel" }).click();
    await expect(left).toBeVisible();
    await page.getByRole("button", { name: "Toggle reports panel" }).click();
    await expect(left).toBeHidden();

    await page.getByRole("button", { name: "Toggle properties panel" }).click();
    await expect(right).toBeVisible();
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});


test("YRF source editing saves the original and refreshes Design", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrfsource-"));
  const file = path.join(folder, "sample.yrf");
  const original = await readFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), "utf8");
  await writeFile(file, original);
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);
    await page.getByRole("button", { name: "Code", exact: true }).click();
    await page.getByRole("button", { name: "Edit source" }).click();
    const editor = page.getByLabel("Code", { exact: true });
    await editor.fill(original.replace("Kop Halaman", "Kop Sumber"));
    await page.getByRole("button", { name: "Save", exact: true }).click();

    const saved = page.getByText(/Original updated/);
    await expect(saved).toBeVisible();
    const savedPath = (await saved.textContent())?.split(":").slice(1).join(":").trim();
    expect(savedPath).toBeTruthy();
    expect(await readFile(savedPath!, "utf8")).toContain("Kop Sumber");
    expect(await readFile(file, "utf8")).toContain("Kop Sumber");
    await expect(page.getByText("Kop Sumber").first()).toBeVisible();
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("YRF switches design pages and saves local properties without altering the legacy payload", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrf-pages-"));
  const file = path.join(folder, "sample.yrf");
  try {
    const original = JSON.parse(await readFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), "utf8"));
    const box = { left: 80, top: 30, width: 500, height: 100 };
    const objects = [
      { ...box, type: "rtf", name: "LocalText", data: "Second page text" },
      { ...box, top: 180, type: "subReport", name: "Detail", reportName: "detail.yrf" },
      { ...box, top: 330, type: "AR.Barcode", name: "LegacyBarcode", text: "Opaque binding", 0: "x" },
    ];
    original.layout.pages.push({ bands: [{ type: "detail", height: 3500, objects }] });
    const source = JSON.stringify(original, null, 2);
    await writeFile(file, source);
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);
    const canvas = page.locator(".yrf-canvas-wrap");
    await expect(canvas.getByText("Second page text")).toHaveCount(0);
    await page.getByRole("combobox", { name: "Design page" }).selectOption({ value: "1" });
    await expect(canvas.getByRole("status")).toContainText("exceed the paper height");
    await expect(canvas.getByText("detail.yrf", { exact: true })).toBeVisible();
    await canvas.getByRole("button", { name: "Second page text" }).click();
    const data = page.getByRole("textbox", { name: "data", exact: true });
    await data.fill("Changed Ω");
    await data.press("Tab");
    await expect(canvas.getByRole("button", { name: "Changed Ω" })).toBeVisible();
    await canvas.getByRole("button", { name: "AR.Barcode" }).click();
    await expect(page.getByRole("textbox", { name: "text", exact: true })).toBeDisabled();
    await page.getByRole("spinbutton", { name: "left", exact: true }).fill("110");
    await page.getByRole("spinbutton", { name: "left", exact: true }).press("Tab");
    await page.getByLabel("Design page").selectOption("0");
    await expect(canvas.getByRole("status")).toHaveCount(0);
    expect(await readFile(file, "utf8")).toBe(source);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText(/Original updated/)).toBeVisible();
    expect(await readFile(file, "utf8")).toBe(source.replace("Second page text", "Changed Ω")
      .replace(/("0": "x",\s+"left": )80/, (_, prefix) => `${prefix}110`));
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test("YRF previews formatted text and explicit symbols and guards linked-report navigation", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrf-literals-"));
  const file = path.join(folder, "parent.yrf");
  const detailFile = path.join(folder, "detail.yrf");
  try {
    const base = await readFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), "utf8");
    const doc = JSON.parse(base);
    const band = doc.layout.pages[0].bands[1];
    const box = { left: 120, top: 660, width: 580, height: 160 };
    band.height = 1320;
    band.objects.push(
      { ...box, type: "barcode", name: "Stock symbol", formatType: "code128", value: "STOCK-009" },
      { ...box, left: 740, type: "qrcode", name: "QR symbol", value: "Ω" },
      { ...box, top: 850, type: "rtf", name: "Styled note", data: "{\\rtf1 Plain {\\b Bold note}}" },
      { ...box, top: 1040, type: "subReport", name: "Linked report", reportName: "detail.yrf" },
    );
    const source = JSON.stringify(doc, null, 2);
    const child = base.replace("Kop Halaman", "Child header");
    await writeFile(file, source);
    await writeFile(detailFile, child);
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);
    const canvas = page.locator(".yrf-canvas-wrap");
    const bars = canvas.getByRole("img", { name: "Code 128", exact: true });
    await expect(bars.locator("rect").first()).toBeVisible();
    await expect(canvas.getByRole("img", { name: "QR Code", exact: true })).toBeVisible();
    await expect(canvas.getByText("Bold note", { exact: true })).toHaveCSS("font-weight", "700");
    await canvas.locator("button.kind-barcode").click();
    const value = page.getByRole("textbox", { name: "value", exact: true });
    await value.fill("STOCK-NEW-BATCH");
    await value.press("Tab");
    await canvas.getByRole("button", { name: "detail.yrf", exact: true }).click();
    await page.getByRole("button", { name: "Open linked YRF" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Cancel", exact: true }).click();
    expect(await readFile(file, "utf8")).toBe(source);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText(/Original updated/)).toBeVisible();
    expect(await readFile(file, "utf8")).toBe(source.replace("STOCK-009", "STOCK-NEW-BATCH"));
    await page.getByRole("button", { name: "Open linked YRF" }).click();
    await expect(canvas.getByText("Child header")).toBeVisible();
    expect(await readFile(detailFile, "utf8")).toBe(child);
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test("YRF Design opens the whole page without stacked sections and edits a group of objects", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrf-canvas-"));
  const file = path.join(folder, "sample.yrf");
  try {
    const document = JSON.parse(await readFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), "utf8"));
    const label = (name: string, left: number, top: number, extra = {}) => ({ type: "label", name, left, top, width: 300, height: 70, caption: name, style: "font-size: 9pt; vertical-align: middle", ...extra });
    document.pageSetting.orientation = 1;
    document.layout.reportHeader = null;
    document.layout.reportFooter = null;
    document.layout.pages = [{ bands: [
      { type: "pageHeader", height: 80, canGrow: true, objects: [label("Alpha", -3, 10), label("Beta", 500, 60), label("Gamma", 900, 120), label("Secret", 10, 10, { visible: "0" })] },
      { type: "groupHeader", height: 0, canGrow: true, objects: [label("Unprinted", 10, 0)] },
      { type: "detail", height: 600, canGrow: true, objects: Array.from({ length: 45 }, (_, index) => label(`Row${index}`, 20 + index % 5 * 400, 10 + Math.floor(index / 5) * 60, { height: 50 })) },
    ] }];
    await writeFile(file, JSON.stringify(document, null, 2));
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);
    const object = (name: string) => page.locator(`.yrf-object[title="label ${name}"]`);
    const box = async (name: string) => (await object(name).boundingBox())!;
    const paper = page.locator(".yrf-page");

    // The full landscape page is visible on open and the growing header pushes the detail down.
    const visible = await page.locator(".yrf-canvas-scroll").evaluate((element) => ({ overflowX: element.scrollWidth - element.clientWidth, overflowY: element.scrollHeight - element.clientHeight }));
    expect(visible.overflowX).toBeLessThanOrEqual(0);
    expect(visible.overflowY).toBeLessThanOrEqual(0);
    const sheet = (await paper.boundingBox())!;
    expect(sheet.width).toBeGreaterThan(sheet.height);
    const gamma = await box("Gamma");
    expect((await box("Row0")).y).toBeGreaterThanOrEqual(gamma.y + gamma.height);

    // Text keeps its proportion to the page at every zoom level.
    const ratio = async () => await object("Beta").evaluate((element) => parseFloat(getComputedStyle(element).fontSize)) / (await paper.boundingBox())!.width;
    const before = await ratio();
    for (let step = 0; step < 3; step++) await page.getByRole("button", { name: "Zoom in", exact: true }).click();
    expect((await paper.boundingBox())!.width).toBeGreaterThan(sheet.width);
    expect(Math.abs(await ratio() / before - 1)).toBeLessThan(0.02);
    await page.getByRole("button", { name: "Fit page" }).click();

    // Items that are not printed stay out of the page until they are asked for.
    await expect(object("Secret")).toHaveCount(0);
    await expect(object("Unprinted")).toHaveCount(0);
    await page.getByRole("button", { name: "Show hidden (2)" }).click();
    await expect(object("Secret")).toBeVisible();
    await expect(object("Unprinted")).toBeVisible();
    await page.getByRole("button", { name: "Show hidden (2)" }).click();

    // Selecting more objects must not move the page, and dragging one moves them all.
    await object("Alpha").click();
    await object("Beta").click({ modifiers: ["Shift"] });
    await object("Gamma").click({ modifiers: ["Shift"] });
    await expect(page.locator(".yrf-object.on")).toHaveCount(3);
    expect((await paper.boundingBox())!.y).toBe(sheet.y);
    const start = await box("Beta");
    await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
    await page.mouse.down();
    await page.mouse.move(start.x + start.width / 2 - 60, start.y + start.height / 2 + 12, { steps: 6 });
    await page.mouse.up();
    await expect(page.locator(".yrf-object.on")).toHaveCount(3);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText(/Original updated/)).toBeVisible();
    const [alpha, beta, third] = JSON.parse(await readFile(file, "utf8")).layout.pages[0].bands[0].objects;
    expect(alpha.left).toBe(-3);
    expect([beta.left, third.left]).toEqual([500, 900]);
    expect(beta.top - 60).toBeGreaterThan(0);
    expect([alpha.top - 10, third.top - 120]).toEqual([beta.top - 60, beta.top - 60]);

    // Aligning more than forty objects is saved, including the last one selected.
    for (let index = 0; index < 45; index++) await object(`Row${index}`).click(index ? { modifiers: ["Shift"] } : {});
    await expect(page.locator(".yrf-object.on")).toHaveCount(45);
    await page.getByRole("button", { name: "Align left" }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect.poll(async () => JSON.parse(await readFile(file, "utf8")).layout.pages[0].bands[2].objects.filter((entry: any) => entry.left === 20).length).toBe(45);
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test("YRF objects can be dragged and resized before saving the original", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrfdrag-"));
  const file = path.join(folder, "sample.yrf");
  await copyFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), file);
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);

    const object = page.locator(".yrf-object").filter({ hasText: "Kop Halaman" }).first();
    await object.click();
    await expect(object).toHaveCSS("cursor", "move");
    for (const [handle, cursor] of Object.entries({ nw: "nwse-resize", n: "ns-resize", ne: "nesw-resize", e: "ew-resize", se: "nwse-resize", s: "ns-resize", sw: "nesw-resize", w: "ew-resize" }))
      await expect(page.locator(`[data-yrf-handle="${handle}"]`)).toHaveCSS("cursor", cursor);
    const box = await object.boundingBox();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(80);
    await page.mouse.move(box!.x + box!.width / 2 + 40, box!.y + box!.height / 2, { steps: 8 });
    await page.mouse.up();

    await page.getByRole("button", { name: "Save", exact: true }).last().click();
    const saved = page.getByText(/Original updated/);
    await expect(saved).toBeVisible();
    const savedPath = (await saved.textContent())?.split(":").slice(1).join(":").trim();
    const copy = JSON.parse(await readFile(savedPath!, "utf8"));
    const moved = copy.layout.pages[0].bands[0].objects[0];
    expect(moved.left).toBeGreaterThan(80);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("unsupported YRF objects do not advertise moving or resizing", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-yrf-cursor-"));
  const file = path.join(folder, "sample.yrf");
  const fixture = JSON.parse(await readFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), "utf8"));
  fixture.layout.pages[0].bands[0].objects[0].script = "inert fixture";
  for (const [index, kind] of ["unsupportedKind", "rtf", "AR.XML"].entries()) fixture.layout.pages[0].bands[0].objects.push({ type: kind, name: `unsupported${index}`, left: 20, top: 150 + index * 40, width: 200, height: 30, style: "color:red", script: "inert fixture" });
  await writeFile(file, JSON.stringify(fixture));
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);
    for (const [index, kind] of ["unsupportedKind", "rtf", "AR.XML"].entries()) {
      const object = page.locator(`.yrf-object[title="${kind} unsupported${index}"]`);
      await selectYrfTreeObject(page, `${kind} · unsupported${index}`);
      await expect(object).not.toHaveCSS("cursor", "move");
      await expect(page.locator(".yrf-handle")).toHaveCount(0);
      await expect(page.locator(".yrf-style-controls button").first()).toBeDisabled();
      await expect(page.getByRole("button", { name: "Remove object" })).toBeDisabled();
      await expect(page.getByLabel("style", { exact: true })).toBeDisabled();
      await expect(page.getByLabel("script", { exact: true })).toHaveCount(0);
    }
    await selectYrfTreeObject(page, "label · ph");
    await expect(page.getByRole("button", { name: "Remove object" })).toBeDisabled();
    await expect(page.getByText("This object contains a vendor script and cannot be removed visually.")).toBeVisible();
  } finally { await rm(folder, { recursive: true, force: true }); }
});


test("parameters and band repeat persist after save", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-params-"));
  try {
    await createInvoice(page, folder);
    await page.getByRole("button", { name: "Add parameter" }).click();
    await page.getByLabel("Parameter name parameter-1").fill("customer");
    await page.getByRole("checkbox", { name: "Required", exact: true }).check();
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    await expect(page.getByText(/Required parameter customer has no value/)).toBeVisible();
    await page.getByRole("button", { name: "Design", exact: true }).click();
    await page.getByLabel("Default value customer").fill("Example customer");
    const header = page.locator(".rs-tree > li").filter({ hasText: "pageHeader" });
    if (await header.locator("button").first().getAttribute("aria-expanded") !== "true") await header.locator("button").first().click();
    await header.getByRole("checkbox", { name: "Repeat" }).uncheck();
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();
    const saved = JSON.parse(await readFile(path.join(folder, "invoice.report.json"), "utf8"));
    expect(saved.parameters).toHaveLength(1);
    expect(saved.parameters[0]).toMatchObject({ id: "customer", defaultValue: "Example customer" });
    expect(saved.bands.find((band: { kind: string }) => band.kind === "pageHeader").repeat).toBe(false);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});


test("multi-select aligns and deletes several native objects", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-multi-"));
  try {
    await createInvoice(page, folder);
    await page.locator('.rs-el[data-id="el-title"]').click();
    await page.locator('.rs-el[data-id="el-subtitle"]').click({ modifiers: ["Shift"] });
    await expect(page.locator(".rs-el.on")).toHaveCount(2);
    await expect(page.getByText("2 objects selected")).toBeVisible();

    await page.getByRole("button", { name: "Align left" }).click();
    const lefts = await page.locator(".rs-el.on").evaluateAll((elements) =>
      elements.map((element) => parseFloat((element as HTMLElement).style.left)),
    );
    expect(new Set(lefts).size).toBe(1);

    await page.getByRole("button", { name: "Remove element" }).click();
    await expect(page.locator(".rs-el.on")).toHaveCount(0);
    await expect(page.locator('.rs-el[data-id="el-title"]')).toHaveCount(0);
    await expect(page.locator('.rs-el[data-id="el-subtitle"]')).toHaveCount(0);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("YRF visual save refreshes the Code source and keeps earlier edits", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrfsync-"));
  const file = path.join(folder, "sample.yrf");
  await copyFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), file);
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);

    const object = page.locator(".yrf-object").filter({ hasText: "Kop Halaman" }).first();
    await object.click();
    const box = await object.boundingBox();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.down();
    await page.mouse.move(box!.x + box!.width / 2 + 30, box!.y + box!.height / 2, { steps: 5 });
    await page.mouse.up();

    await page.getByRole("button", { name: "Save", exact: true }).last().click();
    const saved = page.getByText(/Original updated/);
    await expect(saved).toBeVisible();
    await page.getByRole("button", { name: "Code", exact: true }).click();
    const editor = page.getByLabel("Code", { exact: true });
    const source = await editor.inputValue();
    expect(JSON.parse(source).layout.pages[0].bands[0].objects[0].left).toBeGreaterThan(80);

    await page.getByRole("button", { name: "Edit source" }).click();
    await editor.fill(source.replace("Kop Halaman", "Kop Setelah Drag"));
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText(/Original updated/).last()).toBeVisible();
    await expect.poll(() => readFile(file, "utf8")).toContain("Kop Setelah Drag");
    const parsed = JSON.parse(await readFile(file, "utf8"));
    expect(parsed.layout.pages[0].bands[0].objects[0].left).toBeGreaterThan(80);
    expect(parsed.layout.pages[0].bands[0].objects[0].caption).toBe("Kop Setelah Drag");
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("YRF unsaved changes prompt before leaving", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrfguard-"));
  const file = path.join(folder, "sample.yrf");
  await copyFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), file);
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);
    await page.locator(".yrf-object").filter({ hasText: "Kop Halaman" }).first().click();
    await page.getByLabel("Caption").fill("Belum disimpan");

    await page.getByRole("button", { name: "← Back to native reports" }).click();
    const dialog = page.getByRole("dialog", { name: "Unsaved YRF changes" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByText("WaiReport (.yrf)").first()).toBeVisible();
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("YRF resize handles change the saved width", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrfresize-"));
  const file = path.join(folder, "sample.yrf");
  await copyFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), file);
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);
    await page.locator(".yrf-object").filter({ hasText: "Kop Halaman" }).first().click();

    const handle = page.locator('[data-yrf-handle="se"]');
    await expect(handle).toBeVisible();
    const box = await handle.boundingBox();
    await page.mouse.move(box!.x + 4, box!.y + 4);
    await page.mouse.down();
    await page.mouse.move(box!.x + 54, box!.y + 24, { steps: 5 });
    await page.mouse.up();
    await page.getByRole("button", { name: "Save", exact: true }).last().click();
    const saved = page.getByText(/Original updated/);
    await expect(saved).toBeVisible();
    const copyPath = (await saved.textContent())?.split(":").slice(1).join(":").trim();
    const parsed = JSON.parse(await readFile(copyPath!, "utf8"));
    expect(parsed.layout.pages[0].bands[0].objects[0].width).toBeGreaterThan(1200);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});


test("formatting palette, borders, rotation and grouping persist", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-format-"));
  try {
    await createInvoice(page, folder);
    await page.locator('.rs-el[data-id="el-title"]').click();
    await page.getByRole("button", { name: "Underline" }).click();
    await page.getByRole("button", { name: "Strikethrough" }).click();
    await page.getByRole("button", { name: "Numbered list" }).click();
    await page.getByLabel("Border width").fill("0.6");
    await page.getByLabel("Rotation").fill("5");
    await expect(page.locator('.rs-el[data-id="el-title"]')).toHaveCSS(
      "text-decoration-line",
      /underline line-through|underline/,
    );

    await page.locator('.rs-el[data-id="el-title"]').click();
    await page.locator('.rs-el[data-id="el-subtitle"]').click({ modifiers: ["Shift"] });
    await expect(page.getByText("2 objects selected")).toBeVisible();
    await page.getByRole("button", { name: "Group", exact: true }).click();
    await page.locator(".rs-canvas").click({ position: { x: 5, y: 5 } });
    await page.locator('.rs-el[data-id="el-title"]').click();
    await expect(page.getByText("2 objects selected")).toBeVisible();
    await page.getByRole("button", { name: "Ungroup" }).click();

    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();
    const saved = JSON.parse(await readFile(path.join(folder, "invoice.report.json"), "utf8"));
    const title = saved.bands[0].elements.find((element: { id: string }) => element.id === "el-title");
    expect(title.props.underline).toBe(true);
    expect(title.props.strike).toBe(true);
    expect(title.props.list).toBe("number");
    expect(title.props.borderWidth).toBe(0.6);
    expect(title.props.rotation).toBe(5);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("YRF canvas switching preserves a caption draft and guards leaving", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrfdraft-"));
  const file = path.join(folder, "sample.yrf");
  await copyFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), file);
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);
    await page.locator(".yrf-object").filter({ hasText: "Kop Halaman" }).first().click();
    await page.getByLabel("Caption").fill("Draft yang aman");
    await page.locator(".yrf-object").filter({ hasText: "Judul Sintetis" }).first().click();
    await page.getByRole("button", { name: "← Back to native reports" }).click();
    const dialog = page.getByRole("dialog", { name: "Unsaved YRF changes" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await page.locator(".yrf-object").filter({ hasText: "Draft yang aman" }).first().click();
    await expect(page.getByLabel("Caption")).toHaveValue("Draft yang aman");
    await page.getByRole("button", { name: "Save", exact: true }).last().click();
    const saved = await page.getByText(/Original updated/).textContent();
    const copy = JSON.parse(await readFile(saved!.split(":").slice(1).join(":").trim(), "utf8"));
    expect(copy.layout.pages[0].bands[0].objects[0].caption).toBe("Draft yang aman");
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test("YRF preview and the saved original use the same typed value after a drag", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrfvalue-"));
  const file = path.join(folder, "sample.yrf");
  await copyFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), file);
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);
    const object = page.locator(".yrf-object").filter({ hasText: "Kop Halaman" }).first();
    await object.click();
    const box = (await object.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down(); await page.mouse.move(box.x + box.width / 2 + 30, box.y + box.height / 2, { steps: 5 }); await page.mouse.up();
    await page.getByLabel("left", { exact: true }).fill("250");
    await page.getByRole("button", { name: "Save", exact: true }).last().click();
    const saved = await page.getByText(/Original updated/).textContent();
    const copy = JSON.parse(await readFile(saved!.split(":").slice(1).join(":").trim(), "utf8"));
    expect(copy.layout.pages[0].bands[0].objects[0].left).toBe(250);
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test("native report typography affects the design canvas", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-type-"));
  try {
    await createInvoice(page, folder);
    const title = page.locator('.rs-el[data-id="el-title"]');
    await title.click();
    await page.getByLabel("Font family").fill("Georgia");
    await page.getByLabel("Font weight").selectOption("700");
    await page.getByRole("checkbox", { name: "Italic" }).check();
    await page.getByLabel("Line height").fill("1.8");
    await expect(title).toHaveCSS("font-family", /Georgia/);
    await expect(title).toHaveCSS("font-weight", "700");
    await expect(title).toHaveCSS("font-style", "italic");
    await expect(title).toHaveCSS("line-height", /43\.2px/);
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test("grouping across sections persists and deletion protection covers keyboard removal", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-cross-band-"));
  try {
    await createInvoice(page, folder);
    await page.locator('.rs-el[data-id="el-title"]').click();
    await page.getByRole("checkbox", { name: "Protect from deletion" }).check();
    await page.locator('.rs-el[data-id="el-seller"]').click({ modifiers: ["Shift"] });
    await expect(page.getByText("Align objects within the same section.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Align top" })).toBeDisabled();
    await page.getByRole("button", { name: "Group", exact: true }).click();
    await expect(page.getByRole("button", { name: "Ungroup", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Remove element", exact: true })).toBeDisabled();
    await page.locator(".rs-canvas").press("Delete");
    await expect(page.getByText("Unlock deletion protection before removing the selection.")).toBeVisible();
    await expect(page.locator('.rs-el[data-id="el-title"]')).toHaveCount(1);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect.poll(async () => {
      const native = JSON.parse(await readFile(path.join(folder, "invoice.report.json"), "utf8"));
      const objects = native.bands.flatMap((band: { elements: Array<{ id: string; groupId?: string }> }) => band.elements);
      const title = objects.find((object: { id: string }) => object.id === "el-title");
      const seller = objects.find((object: { id: string }) => object.id === "el-seller");
      return !!title?.groupId && title.groupId === seller?.groupId && title.props.deleteLocked === true;
    }).toBe(true);
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test("YRF Code draft is guarded before returning to Design", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrfcodedraft-"));
  const file = path.join(folder, "sample.yrf");
  await copyFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), file);
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);
    await page.getByRole("button", { name: "Code", exact: true }).click();
    await page.getByRole("button", { name: "Edit source" }).click();
    const code = page.getByLabel("Code", { exact: true });
    await code.fill((await code.inputValue()).replace("Kop Halaman", "Code draft"));
    await page.getByRole("button", { name: "Design (approximate)" }).click();
    const dialog = page.getByRole("dialog", { name: "Unsaved YRF changes" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(code).toHaveValue(/Code draft/);
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test("YRF textbox text and dataField persist on Save", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrf-textbox-"));
  const file = path.join(folder, "textbox.yrf");
  const document = JSON.parse(await readFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), "utf8"));
  const textbox = document.layout.pages[0].bands[1].objects[0];
  delete textbox.caption;
  textbox.text = "";
  textbox.dataField = "invoice.number";
  const original = JSON.stringify(document, null, 2);
  await writeFile(file, original);
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);
    await expect(page.locator(".yrf-object.on")).toHaveCount(1);
    await selectYrfTreeObject(page, "textbox · tb");
    await expect(page.getByLabel("Caption")).toBeEnabled();
    await page.getByLabel("Caption").fill("Customer");
    await page.getByLabel("Data field").fill("invoice.customer");
    await page.getByRole("button", { name: "Save", exact: true }).last().click();
    const saved = await page.getByText(/Original updated/).textContent();
    const copy = JSON.parse(await readFile(saved!.split(":").slice(1).join(":").trim(), "utf8"));
    expect(copy.layout.pages[0].bands[1].objects[0].text).toBe("Customer");
    expect(copy.layout.pages[0].bands[1].objects[0].dataField).toBe("invoice.customer");
    const savedOriginal = await readFile(file, "utf8");
    expect(savedOriginal).toContain("Customer");
    expect(savedOriginal).toContain("invoice.customer");
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test("YRF palette adds and drags objects before a single Save", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrf-palette-"));
  const file = path.join(folder, "sample.yrf");
  await copyFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), file);
  const original = await readFile(file, "utf8");
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);
    await expect(page.getByRole("heading", { name: "Palette" })).toBeVisible();
    await page.locator(".yrf-palette").getByRole("button", { name: "Text" }).click();
    await page.getByLabel("Caption").fill("New report text");
    const band = page.locator(".yrf-band").nth(1);
    await page.locator(".yrf-palette").getByRole("button", { name: "Field" }).dragTo(band);
    await page.getByLabel("Data field").fill("invoice.customer");
    expect(await readFile(file, "utf8")).toBe(original);
    await page.getByRole("button", { name: "Save", exact: true }).last().click();
    const saved = await page.getByText(/Original updated/).textContent();
    const copy = JSON.parse(await readFile(saved!.split(":").slice(1).join(":").trim(), "utf8"));
    const objects = [...copy.layout.pages.flatMap((entry: any) => entry.bands.flatMap((item: any) => item.objects)), ...(copy.layout.reportHeader?.objects ?? []), ...(copy.layout.reportFooter?.objects ?? [])];
    expect(objects.some((object: any) => object.caption === "New report text")).toBe(true);
    expect(objects.some((object: any) => object.dataField === "invoice.customer")).toBe(true);
    expect((await readdir(folder)).filter(name => name.endsWith(".yrf"))).toEqual(["sample.yrf"]);
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test("YRF image and static table and form layouts save to the opened report", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrf-image-"));
  const file = path.join(folder, "sample.yrf");
  await copyFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), file);
  const original = await readFile(file, "utf8");
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);
    await page.locator(".yrf-palette").getByRole("button", { name: "Image" }).click();
    await page.getByLabel("Import image").setInputFiles({ name: "pixel.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aWQAAAAASUVORK5CYII=", "base64") });
    await expect(page.locator(".yrf-object.kind-image img")).toBeVisible();
    await page.locator(".yrf-right").getByLabel("width", { exact: true }).fill("650");
    await page.locator(".yrf-palette").getByRole("button", { name: "Table layout" }).click();
    await page.locator(".yrf-palette").getByRole("button", { name: "Form layout" }).dragTo(page.locator(".yrf-band").first());
    expect(await readFile(file, "utf8")).toBe(original);
    await page.getByRole("button", { name: "Save", exact: true }).last().click();
    const saved = await page.getByText(/Original updated/).textContent();
    const copy = JSON.parse(await readFile(saved!.split(":").slice(1).join(":").trim(), "utf8"));
    const objects = [...copy.layout.pages.flatMap((entry: any) => entry.bands.flatMap((item: any) => item.objects)), ...(copy.layout.reportHeader?.objects ?? []), ...(copy.layout.reportFooter?.objects ?? [])];
    expect(objects.some((object: any) => object.type === "image" && object.width === 650 && object.data.startsWith("data:image/png;base64,"))).toBe(true);
    expect(objects.some((object: any) => object.caption === "Column 1")).toBe(true);
    expect(objects.some((object: any) => object.caption === "Field")).toBe(true);
    expect((await readdir(folder)).filter(name => name.endsWith(".yrf"))).toEqual(["sample.yrf"]);
  } finally { await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});

test("YRF zoom and raw ruler are visual while colors persist on Save", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-yrf-view-"));
  const file = path.join(folder, "sample.yrf");
  await copyFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), file);
  const original = await readFile(file, "utf8");
  try {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);
    const paper = page.locator(".yrf-page");
    const initial = await paper.evaluate((element) => element.getBoundingClientRect().width);
    await page.getByRole("button", { name: "Zoom in", exact: true }).click();
    expect(await paper.evaluate((element) => element.getBoundingClientRect().width)).toBeGreaterThan(initial);
    await page.getByRole("button", { name: "Grid", exact: true }).click();
    await expect(paper).toHaveCSS("background-image", /linear-gradient/);
    await page.getByRole("button", { name: "Ruler", exact: true }).click();
    await expect(paper.locator(".report-rulers")).toContainText("raw units");
    await page.locator(".yrf-palette").getByRole("button", { name: "Box", exact: true }).click();
    await page.getByLabel("Fill color").fill("#aabbcc");
    await page.getByLabel("Border color").fill("#123456");
    const box = page.locator(".yrf-object.kind-shape.on");
    await expect(box).toHaveCSS("background-color", "rgb(170, 187, 204)");
    await expect(box).toHaveCSS("border-top-color", "rgb(18, 52, 86)");
    const beforeLeft = Number(await page.getByLabel("left", { exact: true }).inputValue());
    const bounds = await box.boundingBox();
    expect(bounds).not.toBeNull();
    await page.mouse.move(bounds!.x + bounds!.width / 2, bounds!.y + bounds!.height / 2);
    await page.mouse.down();
    await page.mouse.move(bounds!.x + bounds!.width / 2 + 25, bounds!.y + bounds!.height / 2, { steps: 4 });
    await page.mouse.up();
    await expect.poll(async () => Number(await page.getByLabel("left", { exact: true }).inputValue())).toBeGreaterThan(beforeLeft);
    expect(await readFile(file, "utf8")).toBe(original);
    await page.getByRole("button", { name: "Save", exact: true }).last().click();
    const saved = await page.getByText(/Original updated/).textContent();
    const copy = JSON.parse(await readFile(saved!.split(":").slice(1).join(":").trim(), "utf8"));
    const objects = [...copy.layout.pages.flatMap((entry: any) => entry.bands.flatMap((band: any) => band.objects)), ...(copy.layout.reportHeader?.objects ?? []), ...(copy.layout.reportFooter?.objects ?? [])];
    expect(objects.some((object: any) => object.type === "shape" && object.style?.includes("background-color: #aabbcc") && object.style?.includes("border-color: #123456"))).toBe(true);
    expect((await readdir(folder)).filter(name => name.endsWith(".yrf"))).toEqual(["sample.yrf"]);
  } finally { await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});

test("YRF endpoint lines move and existing scalar values can be edited", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrf-line-"));
  const file = path.join(folder, "line.yrf");
  const document = JSON.parse(await readFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), "utf8"));
  const line = document.layout.pages[0].bands[1].objects[1];
  delete line.left; delete line.top; delete line.width; delete line.height;
  Object.assign(line, { x1: 80, y1: 160, x2: 600, y2: 160, style: "color:blue", visible: true });
  await writeFile(file, JSON.stringify(document, null, 2));
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);
    await selectYrfTreeObject(page, "line · ln");
    await expect(page.getByLabel("left", { exact: true })).toBeEnabled();
    await page.getByLabel("left", { exact: true }).fill("100");
    await page.getByLabel("style", { exact: true }).fill("color:red");
    await page.getByLabel("style", { exact: true }).blur();
    await page.getByLabel("visible", { exact: true }).selectOption("false");
    await page.getByRole("button", { name: "Save", exact: true }).last().click();
    const saved = await page.getByText(/Original updated/).textContent();
    const copy = JSON.parse(await readFile(saved!.split(":").slice(1).join(":").trim(), "utf8"));
    expect(copy.layout.pages[0].bands[1].objects[1].x1).toBe(100);
    expect(copy.layout.pages[0].bands[1].objects[1].x2).toBe(620);
    expect(copy.layout.pages[0].bands[1].objects[1].style).toBe("color:red");
    expect(copy.layout.pages[0].bands[1].objects[1].visible).toBe(false);
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test("YRF can remove an existing object and save the original", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrf-remove-"));
  const file = path.join(folder, "sample.yrf");
  await copyFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), file);
  const original = await readFile(file, "utf8");
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);
    await selectYrfTreeObject(page, "textbox · tb");
    await page.getByRole("button", { name: "Remove object" }).click();
    await expect(page.locator(".yrf-tree button").filter({ hasText: "textbox · tb" })).toHaveCount(0);
    expect(await readFile(file, "utf8")).toBe(original);
    await page.getByRole("button", { name: "Save", exact: true }).last().click();
    const saved = await page.getByText(/Original updated/).textContent();
    const copy = JSON.parse(await readFile(saved!.split(":").slice(1).join(":").trim(), "utf8"));
    expect(copy.layout.pages[0].bands[1].objects.some((object: any) => object.name === "tb")).toBe(false);
    expect((await readdir(folder)).filter(name => name.endsWith(".yrf"))).toEqual(["sample.yrf"]);
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test("YRF exit protects unsaved changes", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrf-exit-"));
  const file = path.join(folder, "sample.yrf");
  await copyFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), file);
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);
    await page.getByLabel("Caption").fill("Unsaved");
    await page.getByRole("button", { name: "Exit", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Unsaved YRF changes" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByLabel("Caption")).toHaveValue("Unsaved");
  } finally { await rm(folder, { recursive: true, force: true }); }
});


test("palette is grouped with icons, remove is red and exit is available", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-ui-"));
  try {
    await createInvoice(page, folder);
    await expect(page.getByText("Text & data")).toBeVisible();
    await expect(page.getByText("Layout", { exact: true })).toBeVisible();
    await expect(page.getByText("Tables", { exact: true })).toBeVisible();
    expect(await page.locator(".rs-palette svg").count()).toBeGreaterThanOrEqual(7);

    await page.locator('.rs-el[data-id="el-title"]').click();
    const remove = page.getByRole("button", { name: "Remove element" });
    await expect(remove).toBeVisible();
    const background = await remove.evaluate((element) => getComputedStyle(element).backgroundColor);
    const channels = background.match(/\d+/g)?.map(Number) ?? [0, 0, 0];
    expect(channels[0]).toBeGreaterThan(120);
    expect(channels[1]).toBeLessThan(120);

    await page.getByRole("button", { name: "Exit" }).click();
    await expect(page.getByRole("button", { name: /Report Studio/ })).toBeVisible();
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("YRF canvas distinguishes object kinds instead of uniform boxes", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrfstyle-"));
  const file = path.join(folder, "sample.yrf");
  await copyFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), file);
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);
    await expect(page.locator(".yrf-object.kind-label").first()).toBeVisible();
    await expect(page.locator(".yrf-object.kind-line").first()).toBeVisible();
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});


test("existing YRF style reflects on canvas and in the saved original", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrfstyle2-"));
  const file = path.join(folder, "sample.yrf");
  await copyFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), file);
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);
    await selectYrfTreeObject(page, "label · ph");

    const object = page.locator(".yrf-object.on");
    await expect(object).toHaveCSS("font-weight", "700");
    await page.locator(".yrf-style-chips").getByRole("button", { name: "Italic" }).click();
    await expect(object).toHaveCSS("font-style", "italic");

    await page.getByRole("button", { name: "Save", exact: true }).last().click();
    const saved = page.getByText(/Original updated/);
    await expect(saved).toBeVisible();
    const copyPath = (await saved.textContent())?.split(":").slice(1).join(":").trim();
    const copy = JSON.parse(await readFile(copyPath!, "utf8"));
    const style = copy.layout.pages[0].bands[0].objects[0].style;
    expect(style).toContain("font-style: italic");
    expect(style).toContain("font-weight: bold");
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("YRF multi-select alignment is written to the opened report on Save", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrfalign-"));
  const file = path.join(folder, "sample.yrf");
  await copyFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), file);
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);

    await selectYrfTreeObject(page, "label · hd");
    await selectYrfTreeObject(page, "label · ph", true);
    await expect(page.getByText("2 objects selected")).toBeVisible();
    await page.getByRole("button", { name: "Align left" }).click();

    await page.getByRole("button", { name: "Save", exact: true }).last().click();
    const saved = page.getByText(/Original updated/);
    await expect(saved).toBeVisible();
    const copyPath = (await saved.textContent())?.split(":").slice(1).join(":").trim();
    const copy = JSON.parse(await readFile(copyPath!, "utf8"));
    const headerLeft = copy.layout.reportHeader.objects[0].left;
    const pageLeft = copy.layout.pages[0].bands[0].objects[0].left;
    expect(headerLeft).toBe(pageLeft);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});


test("structure sections can be reordered and persist", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-reorder-"));
  try {
    await createInvoice(page, folder);
    await page.getByRole("button", { name: "Move section down: reportTitle" }).click();
    await page.locator(".rs-tree > li > button").first().click();
    await page.getByRole("checkbox", { name: "Page break before" }).first().check();
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();
    const saved = JSON.parse(await readFile(path.join(folder, "invoice.report.json"), "utf8"));
    expect(saved.bands[0].kind).not.toBe("reportTitle");
    expect(saved.bands[1].kind).toBe("reportTitle");
    expect(saved.bands.some((band: { pageBreakBefore?: boolean }) => band.pageBreakBefore === true)).toBe(true);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("native Layers reorder the selected section as a draft and persist on Save", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-layers-"));
  try {
    await createInvoice(page, folder);
    const file = path.join(folder, "invoice.report.json");
    const original = await readFile(file, "utf8");
    await page.locator('.rs-el[data-id="el-title"]').click();
    const layers = page.locator(".rs-layers");
    await expect(layers.getByRole("button", { name: /text · el-title/ })).toHaveAttribute("aria-pressed", "true");
    await layers.getByRole("button", { name: "Send to Back: el-title" }).click();
    expect(await readFile(file, "utf8")).toBe(original);
    await expect(layers.locator(".rs-layer-list > li").last()).toContainText("el-title");
    const modifier = process.platform === "darwin" ? "Meta" : "Control";
    await page.keyboard.press(`${modifier}+z`);
    await expect(layers.locator(".rs-layer-list > li").last()).not.toContainText("el-title");
    await page.keyboard.press(`${modifier}+Shift+z`);
    await expect(layers.locator(".rs-layer-list > li").last()).toContainText("el-title");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();
    const before = JSON.parse(original), saved = JSON.parse(await readFile(file, "utf8"));
    const oldBand = before.bands.find((band: any) => band.id === "band-title");
    const newBand = saved.bands.find((band: any) => band.id === "band-title");
    expect(newBand.elements[0].id).toBe("el-title");
    expect(newBand.elements.find((element: any) => element.id === "el-title").box).toEqual(oldBand.elements.find((element: any) => element.id === "el-title").box);
  } finally { await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});

test("vehicle collateral form creates a native report and previews the supplied record", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-collateral-"));
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await setReportFolder(page, folder);
    await page.getByRole("button", { name: /Vehicle collateral form/ }).click();
    await page.getByRole("button", { name: "Create report", exact: true }).click();
    await expect(page.locator(".rs-page")).toBeVisible();
    const saved = JSON.parse(await readFile(path.join(folder, "vehicleCollateral.report.json"), "utf8"));
    expect(saved.datasets[0].schema.fields).toContain("chassisNumber");
    await page.locator(".rs-data").fill('{"collateral":{"applicationNumber":"APP-001","chassisNumber":"FRAME-TEST-001"}}');
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    const preview = page.frameLocator("iframe");
    await expect(preview.getByText("FRAME-TEST-001")).toBeVisible();
    await expect(preview.locator(".report-page")).toHaveCount(1);
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test("pre-analysis template creates, saves, reopens and exports", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-pretpl-"));
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await setReportFolder(page, folder);
    await page.getByRole("button", { name: /Credit pre-analysis/ }).click();
    await page.getByRole("button", { name: "Create report", exact: true }).click();
    await expect(page.locator(".rs-page")).toBeVisible();
    await expect(page.getByText("LAPORAN ANALISIS KREDIT").first()).toBeVisible();
    await page.locator('.rs-el[data-id="el-pre-title"]').click();
    await page.getByRole("textbox", { name: "Content", exact: true }).fill("LAPORAN ANALISIS KREDIT 2026");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();
    const savedPath = path.join(folder, "preAnalysis.report.json");
    const saved = JSON.parse(await readFile(savedPath, "utf8"));
    expect(saved.bands.some((band: { id: string }) => band.id === "band-signature")).toBe(true);
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export", exact: true }).click();
    const confirmation = page.getByRole("dialog", { name: "Review export warnings" });
    await expect(confirmation).toBeVisible();
    await confirmation.getByRole("button", { name: "Download anyway" }).click();
    const download = await downloadPromise;
    expect(await download.path()).not.toBeNull();
    await page.getByRole("button", { name: "Back to home" }).click();
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await pickReportAfterLaunch(page, /preAnalysis|Pra-analisis|Credit pre-analysis/);
    await expect(page.getByRole("textbox", { name: "Report title" })).toBeVisible();
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});


test("marquee selection styles multiple report objects together", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-marquee-"));
  try {
    await createInvoice(page, folder);
    const title = await page.locator('.rs-el[data-id="el-title"]').boundingBox();
    const subtitle = await page.locator('.rs-el[data-id="el-subtitle"]').boundingBox();
    expect(title).not.toBeNull();
    expect(subtitle).not.toBeNull();
    const left = Math.min(title!.x, subtitle!.x) - 4;
    const top = Math.min(title!.y, subtitle!.y) - 4;
    const right = Math.max(title!.x + title!.width, subtitle!.x + subtitle!.width) + 4;
    const bottom = Math.max(title!.y + title!.height, subtitle!.y + subtitle!.height) + 4;
    await page.mouse.move(left, top);
    await page.mouse.down();
    await page.mouse.move(right, bottom, { steps: 6 });
    await page.mouse.up();
    await expect(page.getByText(/\d+ objects selected/)).toBeVisible();
    await page.locator(".rs-right .rs-style-chips").getByRole("button", { name: "Heading 1" }).click();
    await expect(page.locator('.rs-el[data-id="el-title"]')).toHaveCSS("font-weight", "700");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();
    const saved = JSON.parse(await readFile(path.join(folder, "invoice.report.json"), "utf8"));
    const elements = saved.bands.flatMap((band: { elements: Array<{ id: string; props: { fontSize?: number } }> }) => band.elements);
    expect(elements.find((element: { id: string }) => element.id === "el-title").props.fontSize).toBe(18);
    expect(elements.find((element: { id: string }) => element.id === "el-subtitle").props.fontSize).toBe(18);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});





test("YRF Code Save and Save copy share protection and keep the original path", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-yrf-original-"));
  const file = path.join(folder, "sample.yrf");
  await copyFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), file);
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /Report Studio/ }).click();
    await openYrfFile(page, file);
    await page.getByRole("button", { name: "Code", exact: true }).click();
    await page.getByRole("button", { name: "Edit source" }).click();
    const editor = page.locator("textarea.yrf-code-area");
    const source = await editor.inputValue();
    const original = await readFile(file);
    await editor.fill(source.replace('"vbScript": ""', '"vbScript": "DO_NOT_EXECUTE"'));
    await page.getByRole("button", { name: "Save copy", exact: true }).click();
    await expect(page.locator(".yrf-code").getByText(/scripts.*remain unchanged/i)).toBeVisible();
    expect(await readdir(folder)).toEqual(["sample.yrf"]);
    expect(await readFile(file)).toEqual(original);
    await editor.fill(source.replace("Kop Halaman", "Kop Halaman Salinan"));
    await page.getByRole("button", { name: "Save copy", exact: true }).click();
    await expect(page.getByText(/Copy saved/)).toBeVisible();
    const copy = (await readdir(folder)).find(name => name !== "sample.yrf");
    expect(copy).toBeDefined();
    expect(await readFile(path.join(folder, copy!), "utf8")).toContain("Kop Halaman Salinan");
    expect(await readFile(file)).toEqual(original);
    await page.getByRole("textbox", { name: "YRF file path" }).fill(file);
    const reopen = page.waitForResponse(response => response.url().endsWith("/api/reports/yrf/open") && response.ok());
    await page.getByRole("button", { name: "Open .yrf" }).click();
    await reopen;
    await expect(page.getByRole("textbox", { name: "YRF file path" })).toHaveValue(await realpath(file));
    await page.getByRole("button", { name: "Code", exact: true }).click();
    await page.getByRole("button", { name: "Edit source" }).click();
    await editor.fill(source.replace("Kop Halaman", "Kop Halaman Asli"));
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText(/Original updated/)).toBeVisible();
    expect(await readFile(file, "utf8")).toContain("Kop Halaman Asli");
    expect((await readdir(folder)).filter((name) => name.includes(".yrf.bak-")).length).toBe(0);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});


test("report panels resize with pointer and keyboard and persist the preference", async ({ page }) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-e2e-panels-"));
  try {
    await createInvoice(page, folder);
    const left = page.locator(".rs-left");
    const before = (await left.boundingBox())!.width;
    const separator = page.getByRole("separator", { name: "Resize report list panel" });
    const box = (await separator.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 40);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 70, box.y + 40, { steps: 4 });
    await page.mouse.up();
    const after = (await left.boundingBox())!.width;
    expect(after).toBeGreaterThan(before + 30);
    await separator.focus();
    await separator.press("ArrowLeft");
    expect((await left.boundingBox())!.width).toBeLessThan(after);
    expect(await page.evaluate(() => localStorage.getItem("uiux-report-left-width"))).not.toBeNull();
    const toggle = page.getByRole("button", { name: "Toggle reports panel" });
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await toggle.click();
    await expect(left).toBeHidden();
    await toggle.click();
    await expect(left).toBeVisible();
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
