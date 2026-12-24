import { test, expect } from "./studio-fixture";
import { openSection, openTab } from "./panels";
import type { FrameLocator, Locator, Page } from "@playwright/test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const roots = new Set<string>();
test.beforeEach(async ({ page }) => { await page.addInitScript(() => localStorage.setItem("uiux-language", "en")); });
test.afterEach(async () => {
  for (const root of roots) await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  roots.clear();
});

const APP = `const items = ["One", "Two"];
export default function App() {
  return (
    <main>
      <h1 className="title">Title</h1>
      <section className="row">
        <div className="a">Alpha</div>
        <div className="b">Beta</div>
        <div className="c">Gamma</div>
      </section>
      <section className="stack">
        <p className="first">First</p>
        <p className="second">Second</p>
      </section>
      <section className="coded">{items.map((item) => <p key={item}>{item}</p>)}</section>
      <ul className="names"><li id="unique">Named</li></ul>
      <div className="tall">End</div>
    </main>
  );
}
`;
const CSS = `body{margin:0;font:16px/1.5 sans-serif}h1,p,ul{margin:0}main{padding:40px}
.row{position:relative;height:200px;padding:0;background:#eee}.row>div{position:absolute;box-sizing:border-box;background:#9cf}
.a{left:40px;top:20px;width:100px;height:40px}.b{left:200px;top:80px;width:100px;height:40px}.c{left:460px;top:140px;width:100px;height:40px}
.stack{padding:20px;margin-top:20px;background:#efe}.stack p{height:40px}.coded{margin-top:20px;padding:20px;background:#fee}
.names{padding:20px}.tall{height:1400px}`;

async function openProject(page: Page) {
  const root = await mkdtemp(path.join(os.tmpdir(), "uiux-react-canvas-"));
  roots.add(root);
  await mkdir(path.join(root, "src"), { recursive: true });
  const files: Record<string, string> = {
    "package.json": JSON.stringify({ name: "canvas", scripts: { dev: "vite" }, dependencies: { react: "19", "react-dom": "19", vite: "8" } }),
    "index.html": '<div id="root"></div><script type="module" src="/src/main.tsx"></script>',
    "src/main.tsx": 'import { createRoot } from "react-dom/client"; import App from "./App"; import "./styles.css"; createRoot(document.getElementById("root")!).render(<App />);',
    "src/styles.css": CSS,
    "src/App.tsx": APP,
  };
  for (const [file, content] of Object.entries(files)) await writeFile(path.join(root, file), content);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Open Existing Project/ }).click();
  await page.getByLabel("Project directory").fill(root);
  await page.getByRole("button", { name: "Analyze project" }).click();
  await page.getByRole("button", { name: "Start local preview" }).click();
  await ready(page);
  return { root, frame: page.frameLocator('iframe[title="Live preview"]'), source: () => readFile(path.join(root, "src/App.tsx"), "utf8") };
}
const ready = (page: Page) => expect(page.locator('.frame-shell[aria-busy="false"]')).toBeVisible({ timeout: 30_000 });
const box = (target: Locator) => target.evaluate((element) => {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + scrollX, y: top + scrollY, width, height };
});
/** The canvas follows a draft after a moment. Until then its frame takes no pointer input. */
const settled = async (page: Page) => {
  await expect(page.getByText("Working…", { exact: true })).toHaveCount(0);
  await expect(page.locator("iframe[title='Live preview']")).not.toHaveCSS("pointer-events", "none");
  await ready(page);
};
const drafts = (page: Page, count: number) => expect(page.locator(`.studio-header[data-draft-count="${count}"]`)).toHaveCount(1);
async function save(page: Page) {
  await page.keyboard.press("ControlOrMeta+s");
  await drafts(page, 0);
  await settled(page);
}
async function zoom(page: Page, percent: number) {
  const label = page.locator(".zoom-label");
  for (let step = 0; step < 25 && !(await label.innerText()).startsWith(`${percent}%`); step += 1)
    await page.getByLabel(Number.parseInt(await label.innerText()) < percent ? "Zoom in" : "Zoom out").click();
  await expect(label).toHaveText(`${percent}%`);
}
/** Presses at a point of the target, given as shares of its size, and drags by page pixels. */
async function drag(page: Page, target: Locator, dx: number, dy: number, { at = [0.5, 0.5], scale = 1, modifiers = [] as string[], hold = async () => {} } = {}) {
  const bounds = (await target.boundingBox())!;
  const x = bounds.x + bounds.width * at[0]!, y = bounds.y + bounds.height * at[1]!;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (const key of modifiers) await page.keyboard.down(key);
  await page.mouse.move(x + dx * scale, y + dy * scale, { steps: 8 });
  await hold();
  await page.mouse.up();
  for (const key of modifiers) await page.keyboard.up(key);
}
const handle = (frame: FrameLocator, name: string) => frame.locator(`[data-uiux-handle="${name}"]`);
const guides = (frame: FrameLocator) => frame.locator('[data-uiux-guide="line"]');
const selection = (page: Page, count: number) => expect(page.getByText(`${count} objects selected`, { exact: true })).toBeVisible();

for (const percent of [50, 100, 160]) test(`Shift+click at an edge, then dragging, moves both objects at ${percent}%`, async ({ page }) => {
  const { frame } = await openProject(page);
  await zoom(page, percent);
  const a = frame.locator(".a"), b = frame.locator(".b"), scale = percent / 100;
  for (const at of [[0.02, 0.5], [0.98, 0.5], [0.5, 0.06], [0.5, 0.94]]) {
    await frame.locator(".title").click();
    await a.click();
    const bounds = (await b.boundingBox())!;
    await page.keyboard.down("Shift");
    await page.mouse.click(bounds.x + bounds.width * at[0]!, bounds.y + bounds.height * at[1]!);
    await page.keyboard.up("Shift");
    await selection(page, 2);
  }
  const before = [await box(a), await box(b)];
  await drag(page, b, 30, 6, { scale, modifiers: ["Alt"], at: [0.3, 0.5] });
  await drafts(page, 1);
  await settled(page);
  const after = [await box(a), await box(b)];
  // One browser pixel is two page pixels at 50%.
  for (const index of [0, 1]) {
    expect(Math.abs(after[index]!.x - before[index]!.x - 30)).toBeLessThanOrEqual(2);
    expect(Math.abs(after[index]!.y - before[index]!.y - 6)).toBeLessThanOrEqual(2);
  }
  expect(after[1]!.x - after[0]!.x).toBeCloseTo(before[1]!.x - before[0]!.x, 1);
  expect(after[1]!.y - after[0]!.y).toBeCloseTo(before[1]!.y - before[0]!.y, 1);
});

for (const percent of [50, 160]) test(`a handle resizes one object at ${percent}% in one undo step`, async ({ page }) => {
  const { frame, source } = await openProject(page);
  await zoom(page, percent);
  const a = frame.locator(".a"), start = await box(a);
  await a.click();
  await drag(page, handle(frame, "se"), 60, 30, { scale: percent / 100, modifiers: ["Alt"] });
  await drafts(page, 1);
  let end = await box(a);
  expect(end).toMatchObject({ x: start.x, y: start.y });
  expect(Math.abs(end.width - 160)).toBeLessThanOrEqual(2);
  expect(Math.abs(end.height - 70)).toBeLessThanOrEqual(2);
  await settled(page);
  // The opposite edge stays when the left edge moves.
  await drag(page, handle(frame, "w"), -20, 0, { scale: percent / 100, modifiers: ["Alt"] });
  await drafts(page, 2);
  const left = await box(a);
  expect(left.x + left.width).toBeCloseTo(end.x + end.width, 0);
  expect(Math.abs(end.x - left.x - 20)).toBeLessThanOrEqual(2);
  await page.keyboard.press("ControlOrMeta+z");
  await drafts(page, 1);
  await settled(page);
  await expect.poll(async () => (await box(a)).x).toBeCloseTo(end.x, 0);
  await save(page);
  expect(await source()).toMatch(/<div style=\{\{ (?:width|height): "[\d.]+px", (?:width|height): "[\d.]+px" \}\} className="a">/);
  end = await box(a);
  expect(Math.abs(end.width - 160)).toBeLessThanOrEqual(2);
});

test("one frame resizes several objects and keeps their share of it", async ({ page }) => {
  const { frame } = await openProject(page);
  await zoom(page, 100);
  const a = frame.locator(".a"), b = frame.locator(".b");
  await a.click();
  await b.click({ modifiers: ["Shift"] });
  await selection(page, 2);
  // Frame: 260 x 100, from (40, 20) in the row.
  await drag(page, handle(frame, "se"), 130, 50, { modifiers: ["Alt"] });
  await drafts(page, 1);
  const row = await box(frame.locator(".row")), first = await box(a), second = await box(b);
  expect([first.x - row.x, first.y - row.y, first.width, first.height].map(Math.round)).toEqual([40, 20, 150, 60]);
  expect([second.x - row.x, second.y - row.y, second.width, second.height].map(Math.round)).toEqual([280, 110, 150, 60]);
  await settled(page);
  await page.keyboard.press("ControlOrMeta+z");
  await drafts(page, 0);
  await settled(page);
  await expect.poll(async () => (await box(b)).width).toBe(100);
});

test("a dragged object lines up with its neighbour, Alt switches that off and Shift keeps one axis", async ({ page }) => {
  const { frame } = await openProject(page);
  await zoom(page, 100);
  const a = frame.locator(".a"), b = frame.locator(".b");
  // Four pixels short of the left edge of Beta.
  await drag(page, a, 156, 0, { hold: async () => { await expect(guides(frame)).not.toHaveCount(0); } });
  await drafts(page, 1);
  await expect(guides(frame)).toHaveCount(0);
  expect((await box(a)).x).toBeCloseTo((await box(b)).x, 1);
  await settled(page);
  await page.keyboard.press("ControlOrMeta+z");
  await drafts(page, 0);
  await settled(page);
  const start = await box(a);
  await drag(page, a, 156, 0, { modifiers: ["Alt"], hold: async () => { await expect(guides(frame)).toHaveCount(0); } });
  await drafts(page, 1);
  expect((await box(a)).x - start.x).toBeCloseTo(156, 1);
  await settled(page);
  await drag(page, a, 12, 60, { modifiers: ["Shift", "Alt"] });
  await drafts(page, 2);
  expect(await box(a)).toMatchObject({ x: start.x + 156, y: start.y + 60 });
});

test("Escape cancels a running drag and keeps the selection", async ({ page }) => {
  const { frame, source } = await openProject(page);
  const a = frame.locator(".a"), start = await box(a);
  await a.click();
  await drag(page, a, 80, 30, { hold: async () => {
    expect((await box(a)).x).not.toBe(start.x);
    await page.keyboard.press("Escape");
    await expect.poll(() => box(a)).toEqual(start);
  } });
  await drafts(page, 0);
  await expect(page.locator(".ui-object-name")).toHaveText("div");
  expect(await source()).toBe(APP);
});

test("the place of a new element is shown before the drop, and code-made areas refuse it", async ({ page }) => {
  const { frame, source } = await openProject(page);
  await zoom(page, 100);
  await openTab(page, "left", "Add");
  const heading = page.locator(".primitive-grid").getByRole("button", { name: "Heading" });
  const over = async (target: Locator, at: [number, number]) => {
    const from = (await heading.boundingBox())!, to = (await target.boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width * at[0], to.y + to.height * at[1], { steps: 8 });
    await page.mouse.move(to.x + to.width * at[0] + 1, to.y + to.height * at[1]);
  };
  const note = frame.locator('[data-uiux-guide="note"]'), line = frame.locator('[data-uiux-guide="insert"]');
  await over(frame.locator(".second"), [0.5, 0.2]);
  await expect(note).toHaveText("Before p");
  await expect(line).toHaveCount(1);
  const mark = await box(line), first = await box(frame.locator(".first"));
  expect(Math.abs(mark.y + mark.height / 2 - first.y - first.height)).toBeLessThanOrEqual(1);
  await page.mouse.up();
  await drafts(page, 1);
  await expect(line).toHaveCount(0);
  await settled(page);
  await save(page);
  expect(await source()).toMatch(/className="first">First<\/p>\n {8}<h2>.*<\/h2>\n {8}<p className="second">/);

  await over(frame.locator(".second"), [0.5, 0.8]);
  await expect(note).toHaveText("Inside section");
  await expect(line).toHaveCount(1);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await drafts(page, 0);
});

test("right click selects and offers the same actions as the keyboard", async ({ page }) => {
  const { frame, source } = await openProject(page);
  const menu = page.getByRole("menu", { name: "Object actions" });
  await frame.locator(".first").click({ button: "right" });
  await expect(menu).toBeVisible();
  await expect(page.locator(".ui-object-name")).toHaveText("p");
  await menu.getByRole("menuitem", { name: /^Duplicate/ }).click();
  await expect(menu).toHaveCount(0);
  await drafts(page, 1);
  await settled(page);
  await expect(frame.getByText("First", { exact: true })).toHaveCount(2);
  // The copy is selected, so it can be moved at once.
  await expect(page.locator(".source-location")).toContainText("App.tsx:13");

  // The menu closes on a press in the canvas and on Escape.
  await frame.locator(".second").click({ button: "right" });
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(page.locator(".ui-object-name")).toHaveText("p");
  await openTab(page, "left", "Layers");
  await page.getByRole("treeitem", { selected: true }).click({ button: "right" });
  await expect(menu).toBeVisible();
  await menu.getByRole("menuitem", { name: /^Delete/ }).click();
  await drafts(page, 2);
  await save(page);
  expect(await source()).not.toContain("Second");
});

test("several objects are copied, pasted into another container and duplicated in one step each", async ({ page }) => {
  const { frame, source } = await openProject(page);
  await frame.locator(".first").click();
  await frame.locator(".second").click({ modifiers: ["Shift"] });
  await selection(page, 2);
  await page.keyboard.press("ControlOrMeta+d");
  await drafts(page, 1);
  await selection(page, 2);
  await settled(page);
  await expect(frame.getByText("First", { exact: true })).toHaveCount(2);
  await page.keyboard.press("ControlOrMeta+z");
  await drafts(page, 0);
  await settled(page);
  await expect(frame.getByText("First", { exact: true })).toHaveCount(1);

  await frame.locator(".first").click();
  await frame.locator(".second").click({ modifiers: ["Shift"] });
  await selection(page, 2);
  await page.keyboard.press("ControlOrMeta+c");
  await frame.locator(".row").click({ position: { x: 5, y: 5 } });
  await expect(page.locator(".ui-object-name")).toHaveText("section");
  await page.keyboard.press("ControlOrMeta+v");
  await drafts(page, 1);
  await settled(page);
  await expect(frame.locator(".row p")).toHaveText(["First", "Second"]);
  await save(page);
  expect((await source()).match(/className="second"/g)).toHaveLength(2);

  // An id may exist only once, so a copy gets a new one.
  await frame.locator("#unique").click();
  await page.keyboard.press("ControlOrMeta+d");
  await drafts(page, 1);
  await settled(page);
  await expect(frame.locator("#uniqueCopy")).toHaveText("Named");
});

test("double click edits plain text in place; Escape restores it and text from code is refused", async ({ page }) => {
  const { frame, source } = await openProject(page);
  const field = frame.locator('textarea[data-uiux-overlay="text"]');
  await frame.locator(".first").dblclick();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("First");
  await page.keyboard.type("Changed & kept");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Enter");
  await expect(field).toHaveCount(0);
  await drafts(page, 1);
  await settled(page);
  await expect(frame.locator(".first")).toHaveText("Changed & kep");

  await frame.locator(".second").dblclick();
  await expect(field).toBeFocused();
  await page.keyboard.type("Gone");
  await page.keyboard.press("Escape");
  await expect(field).toHaveCount(0);
  await drafts(page, 1);
  await expect(frame.locator(".second")).toHaveText("Second");
  await save(page);
  expect(await source()).toContain("Changed &amp; kep</p>");

  await frame.locator(".coded p").first().dblclick();
  await expect(page.locator(".selection-warning")).toBeVisible();
  await expect(field).toHaveCount(0);
});

test("Ctrl+A widens the selection, and the zoom and pan keys leave the draft alone", async ({ page }) => {
  const { frame } = await openProject(page);
  await frame.locator(".b").click();
  await page.keyboard.press("ControlOrMeta+a");
  await selection(page, 3);
  await page.keyboard.press("ControlOrMeta+a");
  await selection(page, 6);

  const label = page.locator(".zoom-label");
  await page.keyboard.press("Shift+Digit0");
  await expect(label).toHaveText("100%");
  const area = (await page.locator(".canvas-area").boundingBox())!;
  await page.mouse.move(area.x + area.width / 2, area.y + 200);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -50);
  await page.keyboard.up("Control");
  await expect(label).toHaveText("110%");
  await page.keyboard.press("Shift+Digit1");
  await expect(label).toHaveAttribute("aria-pressed", "true");

  const scroll = () => frame.locator("html").evaluate(() => Math.round(scrollY));
  await page.keyboard.down("Space");
  await page.mouse.move(area.x + 300, area.y + 300);
  await page.mouse.down();
  await page.mouse.move(area.x + 300, area.y + 200, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up("Space");
  expect(await scroll()).toBeGreaterThan(80);
  await selection(page, 6);
  await drafts(page, 0);
});

test("a key pressed right after a click acts on the object that was clicked", async ({ page }) => {
  // The canvas reports a click later than the key arrives, as in a slower browser.
  await page.addInitScript(() => {
    if (window.top !== window) return;
    window.addEventListener("message", (event) => {
      if (!event.isTrusted || !String(event.data?.type).startsWith("uiux:")) return;
      event.stopImmediatePropagation();
      const { data, origin, source } = event;
      setTimeout(() => window.dispatchEvent(new MessageEvent("message", { data, origin, source })), 60);
    }, true);
  });
  const { frame, source } = await openProject(page);
  await frame.locator(".a").click();
  await expect(page.locator(".ui-object-name")).toHaveText("div");
  await frame.locator(".first").click();
  await page.keyboard.press("Delete");
  await drafts(page, 1);
  await settled(page);
  await expect(frame.locator(".first")).toHaveCount(0);
  await expect(frame.locator(".a")).toHaveCount(1);

  await frame.locator("#unique").click();
  await page.keyboard.press("ControlOrMeta+d");
  await drafts(page, 2);
  await settled(page);
  await expect(frame.locator("#uniqueCopy")).toHaveText("Named");

  await frame.locator(".second").click();
  await page.keyboard.press("ArrowRight");
  await drafts(page, 3);
  await save(page);
  expect(await source()).toContain('style={{ marginLeft: "1px" }} className="second"');
});

test("Ctrl+S while text is edited on the canvas saves that text", async ({ page }) => {
  const { frame, source } = await openProject(page);
  const field = frame.locator('textarea[data-uiux-overlay="text"]');
  await frame.locator(".first").dblclick();
  await expect(field).toBeFocused();
  await page.keyboard.type("Saved at once");
  await page.keyboard.press("ControlOrMeta+s");
  await expect(field).toHaveCount(0);
  await expect.poll(source).toContain("Saved at once</p>");
  await drafts(page, 0);
});

test("an object is still found after many moves that leave the page open", async ({ page }) => {
  const { frame, source } = await openProject(page);
  await frame.locator(".first").click();
  for (let step = 1; step <= 15; step += 1) {
    await page.keyboard.press(step % 2 ? "ArrowRight" : "ArrowDown");
    await drafts(page, step);
    await expect(page.getByText("Working…", { exact: true })).toHaveCount(0);
  }
  await frame.locator(".second").click();
  await expect(page.getByRole("textbox", { name: "Text content" })).toHaveValue("Second");
  await save(page);
  expect(await source()).toContain('style={{ marginLeft: "8px", marginTop: "7px" }} className="first"');
});

test("objects are spread evenly and lined up with their container", async ({ page }) => {
  const { frame } = await openProject(page);
  const [a, b, c] = [".a", ".b", ".c"].map((name) => frame.locator(name)) as [Locator, Locator, Locator];
  await a.click();
  await b.click({ modifiers: ["Shift"] });
  await c.click({ modifiers: ["Shift"] });
  await selection(page, 3);
  await page.getByRole("button", { name: "Distribute horizontally" }).click();
  await drafts(page, 1);
  const places = [await box(a), await box(b), await box(c)];
  expect(places[1]!.x - places[0]!.x).toBeCloseTo(places[2]!.x - places[1]!.x, 0);
  await settled(page);
  await a.click();
  await expect(page.locator(".ui-object-name")).toHaveText("div");
  const layout = await openSection(page, "Layout");
  await layout.getByRole("button", { name: "Align right" }).click();
  await drafts(page, 2);
  const row = await box(frame.locator(".row")), end = await box(a);
  expect(end.x + end.width).toBeCloseTo(row.x + row.width, 0);
});

test("keys in Report Studio leave the selected React element alone", async ({ page }) => {
  const { frame, source } = await openProject(page);
  await frame.locator(".first").click();
  await expect(page.locator(".ui-object-name")).toHaveText("p");
  await page.getByRole("button", { name: "Leave project workspace" }).click();
  await page.getByRole("button", { name: /Report Studio/ }).click();
  await expect(page.getByRole("dialog", { name: "How do you want to start?" })).toBeVisible();
  const edits: string[] = [];
  page.on("request", (request) => { if (/\/api\/draft\//.test(request.url())) edits.push(request.url()); });
  for (const key of ["ArrowRight", "Delete", "ControlOrMeta+z", "ControlOrMeta+d"]) await page.keyboard.press(key);
  await page.waitForTimeout(300);
  expect(edits).toEqual([]);
  expect(await source()).toBe(APP);
});
