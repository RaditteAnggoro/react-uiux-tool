import { test, expect } from "./studio-fixture";
import { openTab } from "./panels";
import type { FrameLocator, Locator, Page } from "@playwright/test";
import { copyFile, cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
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

async function temporary() {
  const root = await mkdtemp(path.join(os.tmpdir(), "uiux-direct-"));
  roots.add(root);
  return root;
}
async function dragBy(page: Page, target: Locator, dx: number, dy: number) {
  const box = (await target.boundingBox())!;
  const x = box.x + 10, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 10 });
  await page.mouse.up();
}
async function sweep(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}

/** Two 60 mm and 40 mm sections: a and b share a row in the first, c sits in the second. */
async function openReport(page: Page, extra: Record<string, unknown> = {}) {
  const folder = await temporary();
  const file = path.join(folder, "probe.report.json");
  const text = (id: string, x: number, y: number, height = 8) => ({ id, type: "text", box: { x, y, width: 30, height }, props: { text: `${id} words here`, fontSize: 9 } });
  const document = {
    ...(buildTemplate("blank") as Record<string, unknown>),
    bands: [
      { id: "first", kind: "detail", height: 60, elements: [text("a", 5, 40), text("b", 45, 40), text("tall", 100, 5, 50)] },
      { id: "second", kind: "detail", height: 40, elements: [text("c", 100, 5)] },
    ],
    ...extra,
  };
  await writeFile(file, serializeReport(document as never));
  await openFile(page, file);
  await expect(page.locator(".rs-page")).toBeVisible();
  const scale = await page.locator('.rs-el[data-id="a"]').evaluate((element) => parseFloat((element as HTMLElement).style.width) / 30);
  return { file, scale, element: (id: string) => page.locator(`.rs-el[data-id="${id}"]`) };
}
async function openFile(page: Page, file: string) {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const origin = new URL(page.url()).origin;
  const session = (await (await page.request.get("/api/session")).json()) as { token: string };
  const response = await page.request.post("/api/reports/root", { headers: { origin, "x-uiux-token": session.token }, data: { path: path.dirname(file) } });
  expect(response.ok()).toBe(true);
  await page.getByRole("button", { name: /Report Studio/ }).click();
  await page.getByRole("dialog", { name: "How do you want to start?" }).getByRole("button", { name: /Open existing report/i }).click();
  await page.locator(".rs-files button").filter({ hasText: path.basename(file) }).first().click();
}
async function saveReport(page: Page, file: string) {
  await page.locator(".rs-bar").getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator(".rs-dirty")).toHaveText("Saved");
  const saved = JSON.parse(await readFile(file, "utf8")) as { bands: Array<{ id: string; elements: Array<{ id: string; groupId?: string; box: { x: number; y: number; width: number } }> }> };
  return { saved, box: (id: string) => saved.bands.flatMap((band) => band.elements).find((item) => item.id === id)!.box, section: (id: string) => saved.bands.find((band) => band.elements.some((item) => item.id === id))!.id };
}

test("report objects chosen with Shift move together, keep their spacing and stay on the page", async ({ page }) => {
  const { file, element, scale } = await openReport(page);
  await element("a").click();
  await element("b").click({ modifiers: ["Shift"] });
  await dragBy(page, element("b"), 20 * scale, 0);
  await expect.poll(async () => parseFloat(await element("a").evaluate((node) => (node as HTMLElement).style.left)) / scale).toBeCloseTo(25, 0);
  await dragBy(page, element("b"), -60 * scale, 0);
  await page.locator(".rs-canvas").focus();
  for (let index = 0; index < 3; index++) await page.keyboard.press("Shift+ArrowLeft");
  const left = await saveReport(page, file);
  expect([left.box("a").x, left.box("b").x]).toEqual([0, 40]);
  await expect(page.locator(".rs-el.on")).toHaveCount(2);
  await dragBy(page, element("b"), 400 * scale, 0);
  const right = await saveReport(page, file);
  // A4 portrait with 16 mm margins leaves 178 mm for objects.
  expect([right.box("a").x, right.box("b").x]).toEqual([108, 148]);
  await element("b").click();
  await expect(page.locator(".rs-el.on")).toHaveCount(1);
});

test("dropping report objects on another section moves them there, or says why it cannot", async ({ page }) => {
  const { file, element, scale } = await openReport(page);
  await element("a").click();
  await element("b").click({ modifiers: ["Shift"] });
  await dragBy(page, element("a"), 0, 30 * scale);
  const moved = await saveReport(page, file);
  expect([moved.section("a"), moved.section("b"), moved.section("c")]).toEqual(["second", "second", "second"]);
  expect([moved.box("a").y, moved.box("b").y]).toEqual([10, 10]);
  await expect(page.locator(".rs-el.on")).toHaveCount(2);

  await element("tall").click();
  await dragBy(page, element("tall"), 0, 55 * scale);
  await expect(page.getByText(/does not fit in that section/)).toBeVisible();
  expect(parseFloat(await element("tall").evaluate((node) => (node as HTMLElement).style.top)) / scale).toBeCloseTo(5, 1);

  await page.locator(".rs-canvas").focus();
  await page.keyboard.press("Control+z");
  await expect(page.locator('.rs-band').first().locator('.rs-el[data-id="a"]')).toHaveCount(1);
});

test("duplicating copies the whole selection, and undo inside a text field leaves the canvas alone", async ({ page }) => {
  const { file, element, scale } = await openReport(page);
  await element("a").click();
  await element("b").click({ modifiers: ["Shift"] });
  await page.getByRole("button", { name: "Group", exact: true }).click();
  await page.locator(".rs-canvas").focus();
  await page.keyboard.press("Control+d");
  await expect(page.locator(".rs-el")).toHaveCount(6);
  await expect(page.locator(".rs-el.on")).toHaveCount(2);
  // The copy covers the middle of its original.
  await element("a").click({ position: { x: 4, y: 4 } });
  await expect(page.locator('.rs-el.on:is([data-id="a"], [data-id="b"])')).toHaveCount(2);
  await expect(page.locator(".rs-el.on")).toHaveCount(2);

  await dragBy(page, element("tall"), 10 * scale, 0);
  const title = page.getByLabel("Report title");
  await title.click();
  await title.press("End");
  await title.pressSequentially("x");
  await title.press("Control+z");
  const saved = await saveReport(page, file);
  expect(saved.box("tall").x).toBe(110);
});

test("a report opens with its full width in view and one way out", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const { element } = await openReport(page);
  const sheet = (await page.locator(".rs-page").boundingBox())!;
  const canvas = (await page.locator(".rs-canvas-wrap").boundingBox())!;
  expect(sheet.x).toBeGreaterThanOrEqual(canvas.x);
  expect(sheet.x + sheet.width).toBeLessThanOrEqual(canvas.x + canvas.width);
  await expect(page.getByRole("button", { name: "Back to home" })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Exit", exact: true })).toHaveCount(0);

  await element("a").click();
  const lock = page.locator(".rs-right .ui-check").first();
  const input = (await lock.locator("input").boundingBox())!, label = (await lock.boundingBox())!;
  expect(input.width).toBeLessThanOrEqual(20);
  expect(input.x - label.x).toBeLessThanOrEqual(2);
  expect((await page.locator('.rs-right input[type="color"]').first().boundingBox())!.height).toBeGreaterThanOrEqual(24);
  expect(await page.locator('.rs-right input[type="color"]').first().evaluate((node) => parseFloat(getComputedStyle(node).paddingTop))).toBeLessThanOrEqual(3);
});

test("arrow keys move the selected YRF objects together", async ({ page }) => {
  const file = path.join(await temporary(), "sample.yrf");
  await copyFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), file);
  await openFile(page, file);
  const objects = page.locator(".yrf-object.kind-label");
  const place = () => objects.evaluateAll((nodes) => nodes.slice(0, 2).map((node) => { const box = node.getBoundingClientRect(); return [box.left, box.top]; }));
  await objects.nth(0).click();
  await objects.nth(1).click({ modifiers: ["Shift"] });
  const before = await place();
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Shift+ArrowDown");
  const after = await place();
  for (const index of [0, 1]) {
    expect(after[index]![0]! - before[index]![0]!).toBeGreaterThan(5);
    expect(after[index]![1]! - before[index]![1]!).toBeGreaterThan(5);
    expect(after[index]![0]! - before[index]![0]!).toBeCloseTo(after[0]![0]! - before[0]![0]!, 1);
  }
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  expect(await place()).toEqual(before);
  await objects.nth(0).click();
  await page.getByLabel("Caption").focus();
  await page.keyboard.press("ArrowLeft");
  expect(await place()).toEqual(before);
});

test("each guide lists the shortcuts of its own editor", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /See what the application can do/ }).click();
  const guide = page.getByRole("dialog", { name: "Interactive user guide" });
  await guide.getByRole("button", { name: /Keyboard shortcuts/ }).click();
  await expect(guide.locator(".shortcut-list")).toContainText("Move the selection 8 px");
  await page.keyboard.press("Escape");
  await openReport(page);
  await page.getByRole("button", { name: "Report guide" }).click();
  const report = page.getByRole("dialog", { name: "Report guide" });
  await report.getByRole("button", { name: /Keyboard shortcuts/ }).click();
  await expect(report.locator(".shortcut-list")).toContainText("Duplicate the selection");
  await expect(report.locator(".shortcut-list")).not.toContainText("8 px");
  expect(await report.locator(".shortcut-list").evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
});

async function openDemo(page: Page) {
  const root = await temporary();
  await cp(path.resolve("fixtures/demo"), root, { recursive: true });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Open Existing Project/ }).click();
  await page.getByLabel("Project directory").fill(root);
  await page.getByRole("button", { name: "Analyze project" }).click();
  await page.getByRole("button", { name: "Start local preview" }).click();
  await expect(page.locator('.frame-shell[aria-busy="false"]')).toBeVisible({ timeout: 30_000 });
  return { root, frame: page.frameLocator('iframe[title="Live preview"]') as FrameLocator };
}
const primary = (page: Page) => page.locator(".ui-object-name");

test("a palette item lands in the container under the pointer, not in the selected one", async ({ page }) => {
  const { frame } = await openDemo(page);
  await frame.locator(".welcome-section").click({ position: { x: 300, y: 6 } });
  await expect(primary(page)).toHaveText("section");
  await openTab(page, "left", "Add");
  await page.locator(".primitive-grid").getByRole("button", { name: "Button" }).dragTo(frame.locator(".help-card h3"));
  await expect(frame.locator(".help-card").getByRole("button", { name: "New button" })).toBeVisible();
  await expect(frame.locator(".welcome-section").getByRole("button", { name: "New button" })).toHaveCount(0);
});

test("a selection box starts on empty page areas and picks only what it encloses", async ({ page }) => {
  const { frame } = await openDemo(page);
  const cards = frame.locator(".stat-card");
  const first = (await cards.nth(0).boundingBox())!, second = (await cards.nth(1).boundingBox())!;
  const before = await cards.nth(0).boundingBox();
  await sweep(page, { x: first.x - 6, y: first.y - 6 }, { x: second.x + second.width + 5, y: second.y + second.height + 5 });
  await expect(page.getByText(/2 objects selected/)).toBeVisible();
  await expect(frame.locator('[data-uiux-selection="primary"]')).toHaveText("article");
  expect(await cards.nth(0).boundingBox()).toEqual(before);
  // A plain click on the same kind of area still selects the container.
  await frame.locator(".welcome-section").click({ position: { x: 300, y: 6 } });
  await expect(primary(page)).toHaveText("section");
});

test("several React objects are deleted together and one undo restores them", async ({ page }) => {
  const { frame } = await openDemo(page);
  await frame.locator(".welcome-section p").click();
  await frame.locator(".help-card p").click({ modifiers: ["Shift"] });
  await expect(page.getByText(/2 objects selected/)).toBeVisible();
  await page.getByRole("button", { name: /Delete selected object/ }).click();
  await expect(frame.locator(".welcome-section p")).toHaveCount(0);
  await expect(frame.locator(".help-card p")).toHaveCount(0);
  await page.keyboard.press("Control+z");
  await expect(frame.locator(".welcome-section p")).toHaveCount(1);
  await expect(frame.locator(".help-card p")).toHaveCount(1);
  // Nothing is left to undo or redo beyond this point, and that is not an error.
  await page.keyboard.press("Control+Shift+z");
  await expect(frame.locator(".help-card p")).toHaveCount(0);
  await page.keyboard.press("Control+Shift+z");
  await page.waitForTimeout(400);
  await expect(page.locator(".error-banner")).toHaveCount(0);
});

test("an object controlled by code stays put while dragged and does not hold back the others", async ({ page }) => {
  const { frame } = await openDemo(page);
  const locked = frame.getByRole("button", { name: "View all projects" }), free = frame.getByRole("button", { name: "Create project" });
  await locked.click();
  await expect(primary(page)).toHaveText(/button/i);
  const start = (await locked.boundingBox())!;
  await page.mouse.move(start.x + 10, start.y + 8);
  await page.mouse.down();
  await page.mouse.move(start.x - 30, start.y + 28, { steps: 6 });
  expect(await locked.boundingBox()).toEqual(start);
  await expect(page.locator(".selection-warning")).toContainText("controlled by application code");
  await page.mouse.up();
  await expect(page.locator(".error-banner:not(.selection-warning)")).toHaveCount(0);

  await free.click();
  await locked.click({ modifiers: ["Shift"] });
  await expect(page.getByText(/2 objects selected/)).toBeVisible();
  const before = (await free.boundingBox())!;
  const saved = page.waitForResponse((response) => /\/api\/draft\/edit/.test(response.url()));
  await dragBy(page, free, -40, 0);
  expect((await saved).ok()).toBe(true);
  expect((await free.boundingBox())!.x).toBeLessThan(before.x - 25);
  expect((await locked.boundingBox())!.x).toBeCloseTo(start.x, 0);
});
