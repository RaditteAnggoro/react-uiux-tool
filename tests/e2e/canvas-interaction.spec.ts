import { test, expect } from "./studio-fixture";
import { openReportFile } from "./panels";
import type { Locator, Page } from "@playwright/test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { buildTemplate, serializeReport } from "../../dist/reports/index.js";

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

type Point = { x: number; y: number };
const middle = async (target: Locator): Promise<Point> => { const box = (await target.boundingBox())!; return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; };
/** A real press, movement and release. `hold` runs while the pointer is still down. */
async function drag(page: Page, from: Point, dx: number, dy: number, hold?: () => Promise<void>) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 10 });
  await hold?.();
  await page.mouse.up();
}
async function sweep(page: Page, from: Point, to: Point) {
  await drag(page, from, to.x - from.x, to.y - from.y);
}
const menuItem = (page: Page, name: string) => page.getByRole("menu").getByRole("menuitem", { name: new RegExp(`^${name}`) });

async function openNative(page: Page, elements?: unknown[]) {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-canvas-"));
  roots.add(folder);
  const file = path.join(folder, "canvas.report.json");
  const text = (id: string, x: number, y: number, extra: Record<string, unknown> = {}) => ({ id, type: "text", box: { x, y, width: 30, height: 8 }, props: { text: `${id} words`, fontSize: 9 }, ...extra });
  const document = {
    ...(buildTemplate("blank") as Record<string, unknown>),
    bands: [
      { id: "first", kind: "detail", height: 80, elements: elements ?? [text("a", 10, 10), text("b", 50, 30), text("c", 120, 50), text("held", 10, 60, { props: { text: "held", layoutLocked: true } })] },
      { id: "second", kind: "detail", height: 12, elements: [text("d", 10, 2)] },
    ],
  };
  await writeFile(file, serializeReport(document as never));
  await openReportFile(page, file);
  await expect(page.locator(".rs-page")).toBeVisible();
  const element = (id: string) => page.locator(`.rs-el[data-id="${id}"]`);
  const scale = () => element("a").evaluate((node) => parseFloat((node as HTMLElement).style.width) / 30);
  const boxes = async () => {
    await page.locator(".rs-bar").getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.locator(".rs-dirty")).toHaveText("Saved");
    const saved = JSON.parse(await readFile(file, "utf8")) as { bands: Array<{ elements: Array<{ id: string; box: { x: number; y: number; width: number; height: number } }> }> };
    return Object.fromEntries(saved.bands.flatMap((band) => band.elements).map((item) => [item.id, item.box]));
  };
  return { element, scale, boxes, selected: page.locator(".rs-el.on"), canvas: page.locator(".rs-canvas") };
}
const reportZoom = (page: Page) => page.locator('label:has(input[type="range"]) > span');
const setZoom = async (page: Page, wanted: string, value: Locator) => {
  for (let step = 0; step < 30 && await value.textContent() !== wanted; step++)
    await page.getByRole("button", { name: parseInt(await value.textContent() ?? "0") > parseInt(wanted) ? "Zoom out" : "Zoom in", exact: true }).click();
  await expect(value).toHaveText(wanted);
};

for (const zoom of ["50%", "100%", "160%"])
  test(`report objects chosen with Shift resize as one frame at ${zoom}, in one step`, async ({ page }) => {
    const { element, scale, boxes, selected } = await openNative(page);
    await setZoom(page, zoom, reportZoom(page));
    await element("a").click();
    await element("b").click({ modifiers: ["Shift"] });
    await expect(page.locator(".rs-handle")).toHaveCount(8);
    // The frame is 70 mm wide from x = 10. Alt places it without snapping.
    const factor = await scale();
    await page.keyboard.down("Alt");
    await drag(page, await middle(page.locator('[data-handle="e"]')), 35 * factor, 0);
    await page.keyboard.up("Alt");
    await expect(selected).toHaveCount(2);
    const wide = await boxes();
    expect(wide.a!.x).toBe(10);
    expect(Math.abs(wide.a!.width - 45)).toBeLessThan(0.6);
    expect(Math.abs(wide.b!.x - 70)).toBeLessThan(0.8);
    expect(Math.abs(wide.b!.width - 45)).toBeLessThan(0.6);
    expect([wide.a!.height, wide.b!.y]).toEqual([8, 30]);
    await page.keyboard.press("ControlOrMeta+z");
    const back = await boxes();
    expect([back.a!.width, back.b!.x, back.b!.width]).toEqual([30, 50, 30]);
  });

test("a report object lines up with its neighbours and shows the distance", async ({ page }) => {
  const { element, scale, boxes } = await openNative(page);
  const factor = await scale();
  await element("b").click();
  // Two pixels short of the left edge of "a".
  await drag(page, await middle(element("b")), -40 * factor + 2, 0, async () => {
    await expect(page.locator(".ui-guide.vertical").first()).toBeVisible();
    await expect(page.locator(".ui-guide span").first()).toHaveText("12 mm");
  });
  await expect(page.locator(".ui-guide")).toHaveCount(0);
  expect((await boxes()).b!.x).toBe(10);
  // Shift keeps the movement on one axis.
  await page.mouse.move((await middle(element("c"))).x, (await middle(element("c"))).y);
  await page.mouse.down();
  await page.keyboard.down("Shift");
  await page.mouse.move((await middle(element("c"))).x + 8, (await middle(element("c"))).y - 60, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  const moved = await boxes();
  expect(moved.c!.x).toBe(120);
  expect(moved.c!.y).toBeLessThan(45);
});

test("a small tremble is a click, and a locked object is selected but stays", async ({ page }) => {
  const { element, scale, boxes, selected } = await openNative(page);
  const factor = await scale();
  await drag(page, await middle(element("a")), 3, 1);
  await expect(selected).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeDisabled();

  await element("held").click({ modifiers: ["Shift"] });
  await expect(selected).toHaveCount(2);
  await expect(page.locator(".ui-lock-mark")).toHaveCount(1);
  await expect(page.getByText("1 selected stay in place (locked)")).toBeVisible();
  await expect(element("held")).toHaveCSS("cursor", "not-allowed");
  await drag(page, await middle(element("a")), 20 * factor, 0);
  const saved = await boxes();
  expect(Math.abs(saved.a!.x - 30)).toBeLessThanOrEqual(1);
  expect([saved.held!.x, saved.held!.y]).toEqual([10, 60]);
});

test("dragging with Shift pressed adds the object and moves the whole selection", async ({ page }) => {
  const { element, scale, boxes, selected } = await openNative(page);
  const factor = await scale();
  await element("a").click();
  const from = await middle(element("b"));
  await page.keyboard.down("Shift");
  await drag(page, from, 12 * factor, 0);
  await page.keyboard.up("Shift");
  await expect(selected).toHaveCount(2);
  const saved = await boxes();
  expect(saved.b!.x - saved.a!.x).toBe(40);
  expect(saved.a!.x).toBeGreaterThan(18);
});

test("a report group opens with a double-click and closes with Escape", async ({ page }) => {
  const text = (id: string, x: number, y: number) => ({ id, type: "text", groupId: "g", box: { x, y, width: 30, height: 8 }, props: { text: `${id} words`, fontSize: 9 } });
  const { element, selected, canvas } = await openNative(page, [text("a", 10, 10), text("b", 50, 30)]);
  await element("a").click();
  await expect(selected).toHaveCount(2);
  await element("a").dblclick();
  await expect(selected).toHaveCount(1);
  // One more double-click on the open object edits its text. Backspace there must not delete the object.
  await element("a").dblclick();
  const editor = page.locator(".rs-inline-edit");
  await expect(editor).toBeFocused();
  await editor.pressSequentially("Nex");
  await editor.press("Backspace");
  await editor.pressSequentially("w");
  await editor.press("Escape");
  await expect(element("a")).toHaveText("New");
  await canvas.focus();
  await page.keyboard.press("Escape");
  await expect(selected).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(selected).toHaveCount(0);
});

test("the right-click menu and shortcuts copy, paste, order and delete report objects", async ({ page }) => {
  const { element, selected, canvas } = await openNative(page);
  await element("a").click();
  await element("b").click({ modifiers: ["Shift"] });
  await element("b").click({ button: "right" });
  await menuItem(page, "Copy").click();
  await expect(page.getByRole("menu")).toHaveCount(0);
  await element("d").click({ button: "right" });
  await expect(selected).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(selected).toHaveCount(1);
  // The section of "d" is too low for the copies.
  await element("d").click({ button: "right" });
  await menuItem(page, "Paste").click();
  await expect(page.locator(".rs-el")).toHaveCount(5);
  await expect(page.getByText(/does not fit in that section/)).toBeVisible();
  await element("c").click();
  await canvas.focus();
  await page.keyboard.press("ControlOrMeta+c");
  await page.keyboard.press("ControlOrMeta+v");
  await page.keyboard.press("ControlOrMeta+v");
  await expect(page.locator(".rs-el")).toHaveCount(7);
  await page.keyboard.press("Delete");
  await expect(page.locator(".rs-el")).toHaveCount(6);
  await page.keyboard.press("ControlOrMeta+a");
  await expect(selected).toHaveCount(5);
  await page.keyboard.press("ControlOrMeta+a");
  await expect(selected).toHaveCount(6);
  // The same key in a text field selects its text, not the canvas.
  await element("a").click();
  await page.getByLabel("Report title").click();
  await page.keyboard.press("ControlOrMeta+a");
  await expect(selected).toHaveCount(1);
  await element("a").click();
  await page.keyboard.press("ControlOrMeta+]");
  await expect(page.locator(".rs-band").first().locator(".rs-el").last()).toHaveAttribute("data-id", "a");
});

test("report objects spread evenly and line up with the page", async ({ page }) => {
  const { element, boxes } = await openNative(page);
  for (const id of ["a", "b", "c"]) await element(id).click({ modifiers: id === "a" ? [] : ["Shift"] });
  await page.getByRole("button", { name: "Distribute horizontally" }).click();
  expect((await boxes()).b!.x).toBe(65);
  await element("a").click();
  await page.getByRole("combobox", { name: "Align to" }).selectOption("page");
  await expect(page.getByRole("button", { name: "Align top" })).toBeDisabled();
  await page.getByRole("button", { name: "Center horizontally", exact: true }).click();
  // The middle of an A4 page, seen from its 16 mm left margin.
  expect((await boxes()).a!.x).toBe(74);
});

test("Space moves the report canvas and Ctrl with the wheel zooms around the pointer", async ({ page }) => {
  const { element, selected } = await openNative(page);
  const zoom = reportZoom(page), scroll = page.locator(".rs-canvas-scroll");
  await setZoom(page, "160%", zoom);
  await element("a").click();
  const left = async () => (await page.locator(".rs-page").boundingBox())!.x;
  const before = await left();
  await scroll.evaluate((node) => { node.scrollLeft = 0; });
  const from = await middle(element("b"));
  await page.keyboard.down("Space");
  await drag(page, from, -80, 0);
  await page.keyboard.up("Space");
  expect(await left()).not.toBe(before);
  await expect(selected).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeDisabled();
  // Away from the edges, where the scroll position has room on both sides.
  await scroll.evaluate((node) => { node.scrollTop = 150; });
  const at = await middle(element("b"));
  await page.mouse.move(at.x, at.y);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, 60);
  await page.keyboard.up("Control");
  await expect(zoom).toHaveText("150%");
  const now = await middle(element("b"));
  expect(Math.hypot(now.x - at.x, now.y - at.y)).toBeLessThan(6);
  await page.keyboard.press("Shift+Digit0");
  await expect(zoom).toHaveText("100%");
});

async function openYrf(page: Page) {
  const folder = await mkdtemp(path.join(os.tmpdir(), "uiux-canvas-yrf-"));
  roots.add(folder);
  const file = path.join(folder, "canvas.yrf");
  const document = JSON.parse(await readFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), "utf8"));
  const label = (name: string, left: number, top: number, extra: Record<string, unknown> = {}) => ({ type: "label", name, left, top, width: 300, height: 80, caption: name, style: "font-size: 8pt", ...extra });
  document.layout.reportHeader.objects = [];
  document.layout.pages[0].bands = [{ type: "detail", name: "Detail", height: 900, objects: [
    label("one", 100, 100), label("two", 500, 300), label("three", 1300, 500), label("scripted", 100, 700, { onFormat: "inert" }),
  ] }, { type: "pageFooter", name: "Footer", height: 200, objects: [label("foot", 100, 40)] }];
  const source = JSON.stringify(document, null, 2);
  await writeFile(file, source);
  await openReportFile(page, file);
  await expect(page.locator(".yrf-page")).toBeVisible();
  const object = (name: string) => page.locator(`.yrf-object[title="label ${name}"]`);
  const scale = () => object("one").evaluate((node) => parseFloat((node as HTMLElement).style.width) / 300);
  const objects = async () => {
    const response = page.waitForResponse((item) => item.url().endsWith("/reports/yrf/save-source"));
    await page.getByRole("button", { name: "Save", exact: true }).click();
    expect((await response).ok()).toBe(true);
    const saved = JSON.parse(await readFile(file, "utf8")) as { layout: { pages: Array<{ bands: Array<{ objects: Array<Record<string, any>> }> }> } };
    return saved.layout.pages[0]!.bands.map((band) => band.objects);
  };
  return { object, scale, objects, selected: page.locator(".yrf-object.on"), canvas: page.locator(".yrf-canvas-scroll"), file, source };
}

for (const zoom of ["50%", "100%", "160%"])
  test(`YRF objects chosen with a rectangle move and resize together at ${zoom}`, async ({ page }) => {
    const { object, scale, objects, selected } = await openYrf(page);
    await setZoom(page, zoom, page.locator(".yrf-zoom-value"));
    await object("one").scrollIntoViewIfNeeded();
    const factor = await scale(), one = (await object("one").boundingBox())!, two = (await object("two").boundingBox())!;
    await sweep(page, { x: one.x - 12, y: one.y - 12 }, { x: two.x + 20, y: two.y + 10 });
    await expect(selected).toHaveCount(2);
    await expect(page.locator(".yrf-handle")).toHaveCount(8);
    await page.keyboard.down("Alt");
    await drag(page, await middle(page.locator('[data-yrf-handle="e"]')), 350 * factor, 0);
    // The frame was 700 units wide, so everything becomes half as wide again.
    await drag(page, { x: one.x + 12, y: one.y + 8 }, 0, 60 * factor);
    await page.keyboard.up("Alt");
    const [first, second] = (await objects())[0]!;
    const near = (value: number, wanted: number) => expect(Math.abs(value - wanted)).toBeLessThanOrEqual(Math.ceil(1.5 / factor));
    expect(first!.left).toBe(100);
    near(first!.width, 450); near(second!.left, 700); near(second!.width, 450);
    expect(first!.height).toBe(80);
    expect(second!.top - first!.top).toBe(200);
    near(first!.top, 160);
  });

test("a YRF object lines up with a neighbour, and one gesture is one undo step", async ({ page }) => {
  const { object, scale, selected, canvas } = await openYrf(page);
  const factor = await scale();
  await object("two").click();
  const left = () => object("two").evaluate((node) => parseFloat((node as HTMLElement).style.left));
  await drag(page, await middle(object("two")), -400 * factor + 2, 0, async () => {
    await expect(page.locator(".ui-guide.vertical").first()).toBeVisible();
    await expect(page.locator(".ui-guide span").first()).toContainText("120");
  });
  expect(await left()).toBeCloseTo(100 * factor, 1);
  await canvas.focus();
  await page.keyboard.press("ControlOrMeta+z");
  expect(await left()).toBeCloseTo(500 * factor, 1);
  await page.keyboard.press("ControlOrMeta+y");
  expect(await left()).toBeCloseTo(100 * factor, 1);
  await expect(selected).toHaveCount(1);
});

test("YRF objects are copied, pasted, duplicated, ordered and deleted together", async ({ page }) => {
  const { object, objects, selected, canvas, file, source } = await openYrf(page);
  await object("one").click();
  await object("two").click({ modifiers: ["Shift"] });
  await page.keyboard.press("ControlOrMeta+c");
  await page.keyboard.press("ControlOrMeta+v");
  await expect(selected).toHaveCount(2);
  await expect(page.locator(".yrf-object")).toHaveCount(7);
  await page.keyboard.press("ControlOrMeta+d");
  await expect(page.locator(".yrf-object")).toHaveCount(9);
  await object("one1").click();
  await object("one1").click({ button: "right" });
  await menuItem(page, "Delete").click();
  await expect(page.locator(".yrf-object")).toHaveCount(8);
  expect(await readFile(file, "utf8")).toBe(source);
  const [detail] = await objects();
  expect(detail!.map((item) => item.name)).toEqual(["one", "two", "three", "scripted", "two1", "one2", "two2"]);
  expect(new Set(detail!.map((item) => item.name)).size).toBe(7);

  // A selection with a protected object cannot be deleted or copied as a whole.
  await object("scripted").click();
  await object("one").click({ modifiers: ["Shift"] });
  await expect(page.getByText("1 selected stay in place (protected)")).toBeVisible();
  await page.keyboard.press("Delete");
  await expect(page.locator(".yrf-object")).toHaveCount(8);
  await object("one").click({ button: "right" });
  await expect(menuItem(page, "Delete")).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Escape");

  await canvas.focus();
  await object("two").click();
  await page.keyboard.press("ControlOrMeta+a");
  await expect(selected).toHaveCount(7);
  await page.keyboard.press("ControlOrMeta+a");
  await expect(selected).toHaveCount(8);
  await page.keyboard.press("Escape");
  await expect(selected).toHaveCount(0);
});

test("YRF text is edited on the page, and the menu follows the clicked object", async ({ page }) => {
  const { object, objects, selected } = await openYrf(page);
  await object("three").dblclick();
  const editor = page.locator(".yrf-inline-edit");
  await expect(editor).toBeFocused();
  await editor.fill("Changed here");
  await editor.press("Backspace");
  await editor.press("Enter");
  await expect(editor).toHaveCount(0);
  await expect(page.locator(".yrf-object")).toHaveCount(5);
  await expect(object("three")).toHaveText("Changed her");
  await object("one").click({ button: "right" });
  await expect(selected).toHaveAttribute("title", "label one");
  await page.keyboard.press("Escape");
  await object("one").click();
  await object("two").click({ modifiers: ["Shift"] });
  await object("three").click({ modifiers: ["Shift"] });
  await page.getByRole("button", { name: "Distribute horizontally" }).click();
  const [detail] = await objects();
  expect(detail!.map((item) => item.left)).toEqual([100, 700, 1300, 100]);
  expect(detail![2]!.caption).toBe("Changed her");
});
