import { test, expect } from "./studio-fixture";
import { openTab } from "./panels";
import type { FrameLocator, Locator, Page } from "@playwright/test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const roots = new Set<string>();
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("uiux-language", "en"));
});
test.afterEach(async () => {
  for (const root of roots) await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  roots.clear();
});

const APP = `import Plain from "./Plain";
export default function App() {
  return (
    <main>
      <h1>Home</h1>
      <p className="css">Css margin</p>
      <p className="rem" style={{ marginLeft: "2rem" }}>Rem margin</p>
      <p className="auto">Auto margin</p>
      <section className="box"><p className="child">Child</p></section>
      <div className="right"><button className="pushed">Pushed</button></div>
      <Plain label="Ignores style" />
      <p className="last">Last</p>
    </main>
  );
}
`;
const CSS = `body{margin:0;font:16px/1.5 sans-serif}p{margin:0}.css{margin:20px 0 10px 40px}.auto{width:200px;margin:0 auto}
.box{padding:20px}.right{display:flex;justify-content:flex-end}h1{margin:0;color:rgb(200,0,0)}
@media(min-width:1100px){h1{color:rgb(0,120,0)}}`;
const screen = (name: string) => `export default function ${name}() {
  return (
    <section>
      <h1>${name} title</h1>
${Array.from({ length: 60 }, (_, index) => `      <p className="row${index}">${name} row ${index}</p>`).join("\n")}
    </section>
  );
}
`;

async function openProject(page: Page, dependencies: Record<string, string> = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), "uiux-wysiwyg-"));
  roots.add(root);
  await mkdir(path.join(root, "src/screens"), { recursive: true });
  const files: Record<string, string> = {
    "package.json": JSON.stringify({ name: "wysiwyg", scripts: { dev: "vite" }, dependencies: { react: "19", "react-dom": "19", vite: "8", ...dependencies } }),
    "index.html": '<div id="root"></div><script type="module" src="/src/main.tsx"></script>',
    "src/main.tsx": 'import { createRoot } from "react-dom/client"; import App from "./App"; import "./styles.css"; createRoot(document.getElementById("root")!).render(<App />);',
    "src/styles.css": CSS,
    "src/App.tsx": APP,
    "src/Plain.tsx": "export default function Plain({ label }: { label: string }) { return <div className=\"plain\">{label}</div>; }",
  };
  for (const name of ["LN01", "DM01", "LN02", "RE01"]) files[`src/screens/${name}.tsx`] = screen(name);
  for (const [file, content] of Object.entries(files)) await writeFile(path.join(root, file), content);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Open Existing Project/ }).click();
  await page.getByLabel("Project directory").fill(root);
  await page.getByRole("button", { name: "Analyze project" }).click();
  await page.getByRole("button", { name: "Start local preview" }).click();
  await ready(page);
  return { root, frame: page.frameLocator('iframe[title="Live preview"]') };
}
const ready = (page: Page) => expect(page.locator('.frame-shell[aria-busy="false"]')).toBeVisible({ timeout: 30_000 });
const place = (target: Locator) => target.evaluate((element) => {
  const rect = element.getBoundingClientRect();
  return { x: rect.left + scrollX, y: rect.top + scrollY };
});
const near = (actual: { x: number; y: number }, expected: { x: number; y: number }) => {
  expect(Math.abs(actual.x - expected.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(actual.y - expected.y)).toBeLessThanOrEqual(1);
};
async function drag(page: Page, target: Locator, dx: number, dy: number) {
  const box = (await target.boundingBox())!;
  const x = box.x + Math.min(box.width / 2, 20), y = box.y + box.height / 2;
  const saved = page.waitForResponse((response) => /\/api\/draft\/edit/.test(response.url()));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 5 });
  await page.mouse.up();
  expect((await saved).ok()).toBe(true);
  await expect(page.getByText("Working…", { exact: true })).toHaveCount(0);
}
async function save(page: Page) {
  const committed = page.waitForResponse((response) => response.url().endsWith("/api/draft/commit"));
  const loaded = page.waitForEvent("framenavigated");
  await page.locator(".canvas-actions").first().getByRole("button", { name: "Save", exact: true }).click();
  expect((await committed).ok()).toBe(true);
  await loaded;
  await ready(page);
}
async function openScreen(page: Page, frame: FrameLocator, name: string) {
  const tree = page.locator(".source-explorer");
  await openTab(page, "left", "Files");
  for (const key of ["dir:src", "dir:src/screens", `file:src/screens/${name}.tsx`]) {
    const row = tree.locator(`[data-tree-key="${key}"]`);
    if (await row.getAttribute("aria-expanded") !== "true") await row.click();
  }
  await tree.locator(".component-row", { hasText: name }).click();
  await expect(frame.getByRole("heading", { name: `${name} title` })).toBeVisible();
  await ready(page);
}

test("the saved position equals the dropped position for margins from CSS, rem, auto and flex", async ({ page }) => {
  test.setTimeout(90_000);
  const { frame } = await openProject(page);
  const shown: Record<string, { x: number; y: number }> = {};
  for (const name of ["css", "rem", "auto", "pushed"]) {
    const target = frame.locator(`.${name}`);
    const before = await place(target);
    await drag(page, target, name === "pushed" ? -30 : 30, name === "css" ? 12 : 0);
    const after = await place(target);
    expect(Math.abs(after.x - before.x)).toBeGreaterThan(25);
  }
  for (const name of ["css", "rem", "auto", "pushed"]) shown[name] = await place(frame.locator(`.${name}`));
  await save(page);
  for (const [name, position] of Object.entries(shown)) near(await place(frame.locator(`.${name}`)), position);

  const css = await place(frame.locator(".css"));
  await frame.locator(".css").click();
  const nudged = page.waitForResponse((response) => response.url().endsWith("/api/draft/edit"));
  await page.keyboard.press("ArrowRight");
  expect((await nudged).ok()).toBe(true);
  near(await place(frame.locator(".css")), { x: css.x + 1, y: css.y });
});

test("a parent and its child move together once, and alignment uses real edges", async ({ page }) => {
  const { root, frame } = await openProject(page);
  const box = frame.locator(".box"), child = frame.locator(".child"), last = frame.locator(".last");
  const start = [await place(box), await place(child)];
  await box.click({ position: { x: 4, y: 4 } });
  await child.click({ modifiers: ["Shift"] });
  await expect(page.getByText(/2 objects selected/)).toBeVisible();
  await drag(page, child, 30, 0);
  const moved = [await place(box), await place(child)].map((position, index) => position.x - start[index]!.x);
  expect(moved[0]).toBeGreaterThan(25);
  expect(Math.abs(moved[0]! - moved[1]!)).toBeLessThanOrEqual(1);

  await frame.locator(".css").click();
  await last.click({ modifiers: ["Shift"] });
  const aligned = page.waitForResponse((response) => /\/api\/draft\/edit/.test(response.url()));
  await page.getByRole("button", { name: "Align left" }).click();
  expect((await aligned).ok()).toBe(true);
  await expect.poll(async () => (await place(frame.locator(".css"))).x).toBe((await place(last)).x);
  await save(page);
  near(await place(frame.locator(".css")), { x: (await place(last)).x, y: (await place(frame.locator(".css"))).y });
  expect(await readFile(path.join(root, "src/App.tsx"), "utf8")).toContain('className="last">Last');
});

test("an object chosen after a drag is the one that changes", async ({ page }) => {
  const { root, frame } = await openProject(page);
  await drag(page, frame.locator(".css"), 30, 0);
  await frame.locator(".last").click();
  await expect(page.locator(".source-location")).toContainText("App.tsx:12");
  const nudged = page.waitForResponse((response) => response.url().endsWith("/api/draft/edit"));
  await page.keyboard.press("ArrowRight");
  expect((await nudged).ok()).toBe(true);
  await save(page);
  expect(await readFile(path.join(root, "src/App.tsx"), "utf8")).toContain('<p style={{ marginLeft: "1px" }} className="last">Last</p>');
});

test("a component that ignores its position returns and says so", async ({ page }) => {
  const { frame } = await openProject(page);
  const plain = frame.locator(".plain");
  const before = await place(plain);
  await drag(page, plain, 40, 0);
  await expect(page.getByText(/does not use the new position/)).toBeVisible({ timeout: 15_000 });
  near(await place(plain), before);
});

test("Desktop renders at its real width, fits the canvas and stays reachable when enlarged", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const { frame } = await openProject(page);
  const area = page.locator(".canvas-area"), stage = page.locator(".frame-stage");
  expect(await frame.locator("html").evaluate(() => innerWidth)).toBe(1280);
  await expect(frame.getByRole("heading", { name: "Home" })).toHaveCSS("color", "rgb(0, 120, 0)");
  const inside = async () => {
    const outer = (await area.boundingBox())!, inner = (await stage.boundingBox())!;
    return inner.x >= outer.x && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height;
  };
  expect(await inside()).toBe(true);
  await page.getByLabel("Canvas width").selectOption("tablet");
  await expect.poll(() => frame.locator("html").evaluate(() => innerWidth)).toBe(768);
  await expect(frame.getByRole("heading", { name: "Home" })).toHaveCSS("color", "rgb(200, 0, 0)");
  expect(await inside()).toBe(true);
  await page.getByLabel("Canvas width").selectOption("desktop");
  for (let step = 0; step < 20; step += 1) await page.getByLabel("Zoom in").click();
  await expect(page.locator(".zoom-label")).toHaveText("200%");
  await area.evaluate((element) => { element.scrollLeft = 0; });
  expect((await stage.boundingBox())!.x).toBeGreaterThanOrEqual((await area.boundingBox())!.x);
  await page.getByRole("button", { name: /Fit to canvas/ }).click();
  await expect.poll(inside).toBe(true);
});

test("several menu screens keep their draft, selection and reading position", async ({ page }) => {
  test.setTimeout(90_000);
  const { root, frame } = await openProject(page);
  const tabs = page.locator(".page-tabs");
  const show = async (name: string) => {
    await tabs.getByRole("tab", { name: new RegExp(name) }).click();
    await expect(frame.getByRole("heading", { name: `${name} title` })).toBeVisible();
    await ready(page);
  };
  await openScreen(page, frame, "LN01");
  await drag(page, frame.locator(".row1"), 30, 0);
  const dropped = await place(frame.locator(".row1"));
  await frame.locator(".row50").scrollIntoViewIfNeeded();
  await frame.locator(".row50").click();
  const scroll = () => frame.locator("html").evaluate(() => Math.round(scrollY));
  const reading = await scroll();
  expect(reading).toBeGreaterThan(0);
  await openScreen(page, frame, "DM01");
  expect(await scroll()).toBe(0);
  await drag(page, frame.locator(".row2"), 30, 0);
  await show("LN01");
  near(await place(frame.locator(".row1")), dropped);
  await expect.poll(scroll).toBe(reading);
  await expect(page.locator(".source-location")).toContainText("LN01.tsx:55");

  // Arrow keys belong to the object just clicked, not to the page tab clicked before it.
  await frame.locator(".row50").click();
  await expect(tabs.getByRole("tab", { name: /LN01/ })).not.toBeFocused();
  const nudged = page.waitForResponse((response) => response.url().endsWith("/api/draft/edit"));
  await page.keyboard.press("ArrowRight");
  expect((await nudged).ok()).toBe(true);
  await expect(tabs.getByRole("tab", { name: /LN01/ })).toHaveAttribute("aria-selected", "true");
  await expect.poll(scroll).toBe(reading);

  await show("DM01");
  await page.locator(".canvas-actions").first().getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByText("Undone in src/screens/LN01.tsx")).toBeVisible();
  await expect(page.locator('.studio-header[data-draft-count="2"]')).toHaveCount(1);
  await ready(page);

  await openScreen(page, frame, "LN02");
  await expect(page.getByText(/Home was closed to make room/)).toBeVisible();
  await expect(tabs.getByRole("tab")).toHaveText([/LN01/, /DM01/, /LN02/]);
  await show("LN01");
  await page.locator(".canvas-actions").first().getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator('.studio-header[data-draft-count="0"]')).toHaveCount(1);
  await expect(tabs.locator(".tab-dirty")).toHaveCount(0);
  for (const [name, row] of [["LN01", "row1"], ["DM01", "row2"]])
    expect(await readFile(path.join(root, `src/screens/${name}.tsx`), "utf8")).toMatch(new RegExp(`marginLeft: "[\\d.]+px" }} className="${row}"`));
  await ready(page);
  await tabs.getByRole("button", { name: "Close LN01" }).click();
  await expect(tabs.getByRole("tab", { name: /DM01/ })).toHaveAttribute("aria-selected", "true");
});

test("a Tailwind project states that its styles are missing from the canvas", async ({ page }) => {
  await openProject(page, { tailwindcss: "4" });
  await expect(page.getByRole("note").filter({ hasText: "Tailwind or PostCSS" })).toBeVisible();
});
