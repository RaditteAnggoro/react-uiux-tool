import { test, expect } from "./studio-fixture";
import { openSection, openTab } from "./panels";
import type { Page } from "@playwright/test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const roots = new Set<string>();
test.beforeEach(async ({ page }) => { await page.addInitScript(() => localStorage.setItem("uiux-language", "en")); });
test.afterEach(async () => {
  for (const root of roots) await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  roots.clear();
});

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="320"><rect width="640" height="320" fill="#0b62c4"/></svg>';
const APP = `export default function App() {
  return (
    <main>
      <section className="top"><p className="lead">Lead</p></section>
      <input className="field" />
      <div className="end">End</div>
    </main>
  );
}
`;
async function openProject(page: Page) {
  const root = await mkdtemp(path.join(os.tmpdir(), "uiux-react-elements-"));
  roots.add(root);
  const files: Record<string, string | Buffer> = {
    "package.json": JSON.stringify({ name: "elements", scripts: { dev: "vite" }, dependencies: { react: "19", "react-dom": "19", vite: "8" } }),
    "index.html": '<div id="root"></div><script type="module" src="/src/main.tsx"></script>',
    "src/main.tsx": 'import { createRoot } from "react-dom/client"; import App from "./App"; import "./styles.css"; createRoot(document.getElementById("root")!).render(<App />);',
    "src/styles.css": "body{margin:0;font:16px/1.5 sans-serif}main{padding:20px}.top{padding:20px;background:#eee}.end{min-height:500px;background:#efe}",
    "src/App.tsx": APP,
    "src/assets/banner.svg": SVG,
    "public/logo kecil.png": PNG,
    "public/notes.txt": "not a picture",
  };
  for (const [file, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), content);
  }
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Open Existing Project/ }).click();
  await page.getByLabel("Project directory").fill(root);
  await page.getByRole("button", { name: "Analyze project" }).click();
  await page.getByRole("button", { name: "Start local preview" }).click();
  await settled(page);
  await openTab(page, "left", "Add");
  return { frame: page.frameLocator('iframe[title="Live preview"]'), source: () => readFile(path.join(root, "src/App.tsx"), "utf8") };
}
const settled = async (page: Page) => {
  await expect(page.getByText("Working…", { exact: true })).toHaveCount(0);
  await expect(page.locator("iframe[title='Live preview']")).not.toHaveCSS("pointer-events", "none");
  await expect(page.locator('.frame-shell[aria-busy="false"]')).toBeVisible({ timeout: 30_000 });
};
const drafts = (page: Page, count: number) => expect(page.locator(`.studio-header[data-draft-count="${count}"]`)).toHaveCount(1);
const button = (page: Page, name: string) => page.locator(".primitive-grid").getByRole("button", { name, exact: true });
async function save(page: Page) {
  await page.keyboard.press("ControlOrMeta+s");
  await drafts(page, 0);
  await settled(page);
}

test("a list, a choice, a box to tick and a table arrive with content and are selected", async ({ page }) => {
  const { frame, source } = await openProject(page);
  const end = frame.locator(".end"), name = page.locator(".ui-object-name");
  let count = 0;
  for (const [label, tag] of [["Label", "label"], ["Link", "a"], ["List", "ul"], ["Text area", "textarea"], ["Select", "select"], ["Checkbox", "label"], ["Table", "table"]] as const) {
    await end.click({ position: { x: 5, y: 8 } });
    await expect(name).toHaveText("div");
    await button(page, label).click();
    await drafts(page, ++count);
    await expect(name).toHaveText(tag);
    await settled(page);
  }
  await expect(end.locator("li")).toHaveText(["First item", "Second item", "Third item"]);
  await expect(end.locator("option")).toHaveText(["First option", "Second option"]);
  await expect(end.getByLabel("New checkbox")).toHaveAttribute("type", "checkbox");
  // The text input of the page gives its look to new inputs, not to a box to tick.
  await expect(end.getByLabel("New checkbox")).not.toHaveClass("field");
  await expect(end.locator("thead th")).toHaveText(["Column 1", "Column 2", "Column 3"]);
  await expect(end.locator("tbody tr")).toHaveCount(2);
  await save(page);
  const text = await source();
  expect(text).toMatch(/<table>\n {8}<thead>\n {10}<tr>\n {12}<th>Column 1<\/th>\n/);
  expect(text).toContain('<a href="#">New link</a>');
  expect(text).toContain("<textarea rows={3} />");
});

test("a table cell is written on the page and a row is copied", async ({ page }) => {
  const { frame, source } = await openProject(page);
  const end = frame.locator(".end"), name = page.locator(".ui-object-name");
  await end.click({ position: { x: 5, y: 8 } });
  await button(page, "Table").click();
  await drafts(page, 1);
  await settled(page);
  await end.locator("tbody td").first().dblclick();
  const cell = frame.locator('[data-uiux-overlay="text"]');
  await cell.fill("Rent");
  await cell.press("Enter");
  await drafts(page, 2);
  await settled(page);
  await expect(end.locator("tbody td").first()).toHaveText("Rent");
  // The arrow key in Layers goes from the cell to its row.
  await end.locator("tbody td").first().click();
  await expect(name).toHaveText("td");
  await openTab(page, "left", "Layers");
  await page.getByRole("treeitem", { selected: true }).focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await expect(name).toHaveText("tr");
  await page.keyboard.press("ControlOrMeta+d");
  await drafts(page, 3);
  await settled(page);
  await expect(end.locator("tbody tr")).toHaveCount(3);
  await expect(end.locator("tbody tr").nth(1).locator("td").first()).toHaveText("Rent");
  await save(page);
  expect((await source()).match(/<td>Rent<\/td>/g)).toHaveLength(2);
});

test("a new element never goes between the rows, items or options of another one", async ({ page }) => {
  const { frame, source } = await openProject(page);
  const end = frame.locator(".end");
  await end.click({ position: { x: 5, y: 8 } });
  await button(page, "List").click();
  await drafts(page, 1);
  await settled(page);
  // The list is selected, and a list takes items only.
  await button(page, "Button").click();
  await expect(page.locator(".component-drop-target")).not.toHaveClass(/ready/);
  await drafts(page, 1);
  await button(page, "Button").dragTo(frame.locator(".end li").nth(1));
  await drafts(page, 2);
  await settled(page);
  await save(page);
  expect(await source()).toMatch(/<li>Second item<button>New button<\/button><\/li>/);
});

test("a picture of the project is chosen from a list, at the place of the drop", async ({ page }) => {
  const { frame, source } = await openProject(page);
  const dialog = page.getByRole("dialog", { name: "Choose a picture from the project" }), images = frame.locator("img");
  await button(page, "Image").dragTo(frame.locator(".lead"));
  const pictures = dialog.getByRole("group").getByRole("button");
  await expect(pictures).toHaveCount(2);
  await expect(dialog.getByRole("button", { name: "Use picture" })).toBeDisabled();
  // The keys of the canvas wait until the list is closed.
  await pictures.first().focus();
  await page.keyboard.press("Delete");
  await page.waitForTimeout(500);
  await drafts(page, 0);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  await drafts(page, 0);

  await button(page, "Image").dragTo(frame.locator(".lead"));
  await dialog.getByLabel("Search pictures").fill("banner assets");
  await expect(pictures).toHaveCount(1);
  await expect(pictures.locator("img")).toHaveAttribute("src", /^data:image\/svg\+xml;base64,/);
  await pictures.first().click();
  await expect(dialog.getByLabel("Description (alt)")).toHaveValue("banner");
  await dialog.getByLabel("Description (alt)").fill("Blue banner");
  await dialog.getByRole("button", { name: "Use picture" }).click();
  await drafts(page, 1);
  await settled(page);
  await expect(page.locator(".ui-object-name")).toHaveText("img");
  await expect(images).toHaveAttribute("alt", "Blue banner");
  await expect.poll(() => images.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.width])).toEqual([640, 320]);
  await save(page);
  expect(await source()).toMatch(/^import bannerImage from "\.\/assets\/banner\.svg";\n[\s\S]*<img src=\{bannerImage\} alt="Blue banner" width=\{320\} \/>/);

  // A double click replaces it, and the import that nothing uses goes away.
  await images.dblclick();
  await expect(dialog.getByLabel("Description (alt)")).toHaveCount(0);
  await pictures.filter({ hasText: "logo kecil.png" }).dblclick();
  await drafts(page, 1);
  await settled(page);
  await expect.poll(() => images.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1);
  await save(page);
  expect(await source()).toMatch(/^export default[\s\S]*<img src="\/logo%20kecil\.png" alt="Blue banner"/);
  // The text tool has nothing to write in a picture and does not open the list.
  const tools = page.getByRole("toolbar", { name: "Tools" });
  await tools.getByRole("button", { name: "Text" }).click();
  await images.click();
  await expect(page.getByText("Only a simple literal text child can be changed here.").first()).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await tools.getByRole("button", { name: "Select" }).click();
  await openTab(page, "right", "Props & events");
  await expect(page.getByRole("button", { name: "Choose from project" })).toBeEnabled();
});

test("the settings form writes one item or row for each line", async ({ page }) => {
  const { frame, source } = await openProject(page);
  await frame.locator(".end").click({ position: { x: 5, y: 8 } });
  const form = await openSection(page, "Element with settings");
  await form.getByRole("combobox", { name: "Element", exact: true }).selectOption("table");
  await expect(form.getByLabel("Initial text")).toHaveValue(/^Column 1 \| Column 2/);
  await form.getByLabel("Initial text").fill("Name | Amount\nRent | 5");
  await form.getByRole("button", { name: "Add inside" }).click();
  await drafts(page, 1);
  await settled(page);
  await expect(frame.locator(".end tr")).toHaveCount(2);
  await save(page);
  expect(await source()).toMatch(/<th>Amount<\/th>[\s\S]*<td>Rent<\/td>/);
});
