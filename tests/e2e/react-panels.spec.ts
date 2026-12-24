import { test, expect } from "./studio-fixture";
import { openSection, openTab } from "./panels";
import type { FrameLocator, Page } from "@playwright/test";
import { cp, mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const roots = new Set<string>();
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (window.top !== window) return;
    localStorage.setItem("uiux-language", "en");
    localStorage.setItem("uiux-theme", "light");
  });
});
test.afterEach(async ({ page }) => {
  if (!page.isClosed()) await page.goto("about:blank", { waitUntil: "domcontentloaded" });
  await Promise.all([...roots].map((root) => rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }).then(() => roots.delete(root))));
});

async function openDemo(page: Page) {
  const root = await mkdtemp(path.join(os.tmpdir(), "uiux-panels-"));
  roots.add(root);
  await cp(path.resolve("fixtures/demo"), root, { recursive: true });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Open Existing Project/ }).click();
  await page.getByLabel("Project directory").fill(root);
  await page.getByRole("button", { name: "Analyze project" }).click();
  await page.getByRole("button", { name: "Start local preview" }).click();
  await expect(page.locator('.frame-shell[aria-busy="false"]')).toBeVisible({ timeout: 30_000 });
  return { frame: page.frameLocator('iframe[title="Live preview"]') as FrameLocator, source: () => readFile(path.join(root, "src/App.tsx"), "utf8") };
}
const right = (page: Page) => page.locator(".ui-panel.right");
const left = (page: Page) => page.locator(".ui-panel.left");
const name = (page: Page) => page.locator(".ui-object-name");
const intro = (frame: FrameLocator) => frame.locator(".welcome-section p");
const drafts = (page: Page, count: number) => expect(page.locator(".studio-header")).toHaveAttribute("data-draft-count", String(count), { timeout: 15_000 });
async function save(page: Page) {
  const committed = page.waitForResponse((response) => response.url().endsWith("/api/draft/commit"));
  await page.getByRole("button", { name: "Save", exact: true }).click();
  expect((await committed).ok()).toBe(true);
  await drafts(page, 0);
}

test("the left tab and folded sections are remembered, and Tab hides both panels", async ({ page }) => {
  const { frame } = await openDemo(page);
  await openTab(page, "left", "Add");
  await expect(left(page).getByRole("button", { name: "Heading" })).toBeInViewport({ ratio: 1 });
  await intro(frame).click();
  for (const label of ["Text content", "Font size", "Text color"]) await expect(right(page).getByLabel(label)).toBeInViewport({ ratio: 1 });

  const layout = right(page).getByRole("heading", { name: "Layout", exact: true }).getByRole("button");
  const before = await layout.getAttribute("aria-expanded");
  await layout.click();
  await expect(layout).not.toHaveAttribute("aria-expanded", before!);

  await intro(frame).click();
  // The click reaches the Studio as a message, which takes the focus off the section heading.
  await expect(layout).not.toBeFocused();
  await page.keyboard.press("Tab");
  await expect(right(page)).toHaveCount(0);
  await expect(left(page)).toHaveClass(/folded/);
  await page.keyboard.press("Tab");
  await expect(right(page)).toBeVisible();
  await expect(left(page)).not.toHaveClass(/folded/);

  // A field keeps the usual meaning of Tab.
  await page.getByLabel("Font size").focus();
  await page.keyboard.press("Tab");
  await expect(right(page)).toBeVisible();
  await expect(page.getByLabel("Font size")).not.toBeFocused();

  expect(await page.evaluate(() => localStorage.getItem("uiux-tab-react"))).toContain("add");
});

test("style fields apply with Enter, step with the arrows, restore with Escape and refuse invalid values", async ({ page }) => {
  const { frame, source } = await openDemo(page);
  await intro(frame).click();
  const width = right(page).getByLabel("Width", { exact: true });
  await width.fill("300");
  await width.press("Escape");
  await expect(width).toHaveValue("");
  await expect(page.locator(".studio-header")).toHaveAttribute("data-draft-count", "0");

  await width.fill("300");
  await width.press("Enter");
  await drafts(page, 1);
  await width.press("ArrowUp");
  await width.press("Shift+ArrowUp");
  await expect(width).toHaveValue("311");
  await expect(intro(frame)).toHaveCSS("width", "311px");

  await width.fill("abc");
  await width.press("Enter");
  await expect(page.getByText(/“abc”/)).toBeVisible();
  await expect(width).toHaveValue("311");
  await save(page);
  expect(await source()).toContain("width: 311");
  expect(await source()).not.toContain("abc");
});

test("one field changes every selected object and shows when their values differ", async ({ page }) => {
  const { frame, source } = await openDemo(page);
  await intro(frame).click();
  const size = right(page).getByLabel("Font size");
  await size.fill("20");
  await size.press("Enter");
  await drafts(page, 1);
  await frame.locator(".help-card p").click({ modifiers: ["Control"] });
  await expect(name(page)).toHaveText("2 objects selected");
  await expect(size).toHaveValue("");
  await expect(size).toHaveAttribute("placeholder", "Mixed");
  await size.fill("18");
  await size.press("Enter");
  for (const text of [intro(frame), frame.locator(".help-card p")]) await expect(text).toHaveCSS("font-size", "18px");
  await expect(size).toHaveValue("18");
  await expect(name(page)).toHaveText("2 objects selected");
  await save(page);
  expect((await source()).match(/fontSize: 18/g)).toHaveLength(2);
});

test("an edit made while the canvas is still loading is drawn once it is ready", async ({ page }) => {
  const { frame } = await openDemo(page);
  let slow = 0;
  await page.route(/\/deps\/react-dom/, async (route) => {
    slow += 1;
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue().catch(() => undefined);
  });
  await openTab(page, "left", "Files");
  await left(page).getByRole("treeitem", { name: "src" }).click();
  await left(page).getByRole("treeitem", { name: /App\.tsx/ }).click();
  await left(page).locator(".component-row", { hasText: "App" }).click();
  const row = (tag: string) => page.locator(".layer-tree .explorer-row", { has: page.locator(".explorer-name", { hasText: new RegExp(`^${tag}$`) }) }).first();
  await row("main").locator(".explorer-chevron").click();
  await row("section").click();
  await openTab(page, "left", "Add");
  await page.locator(".primitive-grid").getByRole("button", { name: "Button" }).dragTo(page.locator(".component-drop-target.ready"));
  await drafts(page, 1);
  expect(slow).toBeGreaterThan(0);
  await expect(frame.getByRole("button", { name: "New button" })).toBeVisible({ timeout: 15_000 });
});

test("quick edits after each other are all kept, together with a new selection and Save", async ({ page }) => {
  const { frame, source } = await openDemo(page);
  await intro(frame).click();
  const panel = right(page);
  await panel.getByLabel("Font size").fill("20");
  await panel.getByLabel("Font size").press("Enter");
  await panel.getByLabel("Width", { exact: true }).fill("300");
  await panel.getByLabel("Width", { exact: true }).press("Enter");
  await panel.getByRole("button", { name: "Bold", exact: true }).click();
  await panel.getByRole("button", { name: "Underline" }).click();
  // The next object is chosen while the edits above are still being applied.
  await page.locator(".layer-tree .explorer-row", { hasText: "Create project" }).first().click();
  await drafts(page, 4);
  await expect(name(page)).toHaveText("button");

  await intro(frame).click();
  await expect(name(page)).toHaveText("p");
  await panel.getByLabel("Text content").fill("Saved from the panel");
  const committed = page.waitForResponse((response) => response.url().endsWith("/api/draft/commit"));
  await page.getByRole("button", { name: "Save", exact: true }).click();
  expect((await committed).ok()).toBe(true);
  const text = await source();
  for (const part of ["Saved from the panel", "fontSize: 20", "width: 300", "fontWeight:", 'textDecorationLine: "underline"']) expect(text).toContain(part);
});

test("a colour is applied once, when the picker closes", async ({ page }) => {
  const { frame, source } = await openDemo(page);
  await intro(frame).click();
  await right(page).getByLabel("Background").evaluate((node) => {
    const input = node as HTMLInputElement;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    for (const value of ["#112233", "#223344", "#334455"]) { set.call(input, value); input.dispatchEvent(new Event("input", { bubbles: true })); }
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await drafts(page, 1);
  await expect(intro(frame)).toHaveCSS("background-color", "rgb(51, 68, 85)");
  await save(page);
  expect(await source()).toContain('"#334455"');
  expect(await source()).not.toContain("#112233");
});

test("the panels stay usable from 1024 to 1920 px and every control has a name", async ({ page }) => {
  await openDemo(page).then(({ frame }) => intro(frame).click());
  for (const [width, height] of [[1920, 1080], [1440, 900], [1280, 800], [1024, 768]] as const) {
    await page.setViewportSize({ width, height });
    // Both panels fold by themselves in a narrow window.
    if (width === 1024) {
      await expect(right(page)).toHaveCount(0);
      await page.getByRole("button", { name: "Toggle right panel" }).click();
    }
    for (const tab of ["Props & events", "Info", "Style"]) {
      await openTab(page, "right", tab);
      const problems = await page.evaluate(() => {
        const found: string[] = [];
        if (document.documentElement.scrollWidth > innerWidth) found.push("page scrolls sideways");
        for (const panel of document.querySelectorAll<HTMLElement>(".ui-panel-body")) if (panel.scrollWidth > panel.clientWidth + 1) found.push("panel scrolls sideways");
        for (const node of document.querySelectorAll<HTMLElement>(".studio-header *, .ui-panel *, .canvas-toolbar *")) {
          const box = node.getBoundingClientRect();
          if (!box.width || !box.height || getComputedStyle(node).visibility === "hidden") continue;
          const own = [...node.childNodes].some((child) => child.nodeType === 3 && child.textContent!.trim());
          if (own && parseFloat(getComputedStyle(node).fontSize) < 12) found.push(`small text: ${node.textContent!.trim().slice(0, 30)}`);
          if (node.matches("button, select, input:not([type=checkbox])") && (box.width < 24 || box.height < 24)) found.push(`small target: ${node.outerHTML.slice(0, 90)}`);
          if (node.matches("button") && !(node.getAttribute("aria-label") || node.textContent!.trim())) found.push(`no name: ${node.outerHTML.slice(0, 90)}`);
        }
        return found;
      });
      expect(problems, `${width}×${height}, ${tab}`).toEqual([]);
    }
  }
  await openSection(page, "Transform");
});

test("narrow windows keep the header buttons apart, and Design keeps its place after Code", async ({ page }) => {
  const { frame } = await openDemo(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await intro(frame).click();
  const mode = page.locator(".mode-control");
  await mode.getByRole("tab", { name: "Code" }).click();
  await page.locator(".canvas-source").evaluate((node) => { node.scrollTop = 300; });
  await mode.getByRole("tab", { name: "Design" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".frame-shell")).toBeInViewport();
  expect(await page.locator(".frame-stage").evaluate((node) => node.scrollTop)).toBe(0);
  const boxes = await page.locator(".studio-header :is(button, select, summary)").evaluateAll((nodes) =>
    nodes.map((node) => node.getBoundingClientRect()).filter((box) => box.width && box.top < 44).map((box) => [box.left, box.right]).sort((a, b) => a[0]! - b[0]!));
  for (let index = 1; index < boxes.length; index += 1) expect(boxes[index]![0]!).toBeGreaterThanOrEqual(boxes[index - 1]![1]! - 1);
});
