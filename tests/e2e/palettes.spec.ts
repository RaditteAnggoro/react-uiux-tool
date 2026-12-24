import { test, expect } from "./studio-fixture";
import { openReportFile, openSection, openTab } from "./panels";
import type { Locator, Page } from "@playwright/test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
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
async function folder() {
  const root = await mkdtemp(path.join(os.tmpdir(), "uiux-palettes-"));
  roots.add(root);
  return root;
}

const dock = (page: Page) => page.getByRole("region", { name: "Palettes" });
async function palette(page: Page, name: string) {
  const tab = dock(page).getByRole("button", { name, exact: true });
  if ((await tab.getAttribute("aria-expanded")) !== "true") await tab.click();
  return dock(page).getByRole("group", { name, exact: true }).first();
}
const tools = (page: Page) => page.getByRole("toolbar", { name: "Tools" });
const undo = (page: Page) => page.keyboard.press("ControlOrMeta+z");
async function drag(page: Page, x: number, y: number, dx: number, dy: number) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 6 });
  await page.mouse.up();
}
/** What a colour picker sends: many movements, then one final choice. */
const pick = (well: Locator, ...colors: string[]) => well.evaluate((input: HTMLInputElement, values) => {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  for (const value of values) { set.call(input, value); input.dispatchEvent(new Event("input", { bubbles: true })); }
  input.dispatchEvent(new Event("change", { bubbles: true }));
}, colors);

type Item = { id: string; type: string; box: { x: number; y: number; width: number; height: number }; props: Record<string, unknown> };
type Saved = { styleTokens: Record<string, unknown>; bands: Array<{ id: string; elements: Item[] }> };
async function openNative(page: Page, name = "colors") {
  const file = path.join(await folder(), `${name}.report.json`);
  const items = Array.from({ length: 10 }, (_, index) => ({
    id: `t${index}`, type: "text", box: { x: 10 + (index % 5) * 32, y: index < 5 ? 5 : 20, width: 28, height: 8 }, props: { text: `Word ${index}`, fontSize: 9, color: index % 2 ? "#111827" : "#334455" },
  }));
  await writeFile(file, serializeReport({ ...(buildTemplate("blank") as object), styleTokens: { colors: { brand: "#16233d", odd: "red" } },
    bands: [{ id: "first", kind: "detail", height: 100, elements: items }, { id: "second", kind: "detail", height: 30, elements: [] }] } as never));
  await openReportFile(page, file);
  await expect(page.locator(".rs-page")).toBeVisible();
  const element = (id: string) => page.locator(`.rs-el[data-id="${id}"]`);
  const onDisk = async () => JSON.parse(await readFile(file, "utf8")) as Saved;
  return {
    element,
    scale: () => element("t0").evaluate((node) => parseFloat((node as HTMLElement).style.width) / 28),
    all: async () => { await element("t0").click(); await page.keyboard.press("ControlOrMeta+a"); await expect(page.locator(".rs-el.on")).toHaveCount(10); },
    saved: async () => {
      await page.locator(".rs-bar").getByRole("button", { name: "Save", exact: true }).click();
      await expect(page.locator(".rs-dirty")).toHaveText("Saved");
      return onDisk();
    },
    onDisk,
  };
}
const styles = (page: Page, property: "color" | "fontFamily" | "textAlign") => page.locator(".rs-el").evaluateAll((nodes, key) =>
  [...new Set(nodes.map((node) => (node as HTMLElement).style[key]))], property);

test("font, colour and alignment of ten report objects are one step each", async ({ page }) => {
  const { all, onDisk } = await openNative(page);
  await all();
  const text = await openSection(page, "Text");
  await text.getByLabel("Font family").pressSequentially("Georgia");
  await page.keyboard.press("Enter");
  expect(await styles(page, "fontFamily")).toEqual(["Georgia"]);
  // Moving through the picker is not a step of its own.
  await pick(text.getByLabel("Color", { exact: true }), "#ff0000", "#00ff00", "#0000ff");
  expect(await styles(page, "color")).toEqual(["rgb(0, 0, 255)"]);
  await text.getByRole("button", { name: "Center", exact: true }).click();
  expect(await styles(page, "textAlign")).toEqual(["center"]);

  await page.locator(".rs-canvas").focus();
  await undo(page);
  expect(await styles(page, "textAlign")).toEqual(["left"]);
  expect(await styles(page, "color")).toEqual(["rgb(0, 0, 255)"]);
  await undo(page);
  expect(await styles(page, "color")).toHaveLength(2);
  expect(await styles(page, "fontFamily")).toEqual(["Georgia"]);
  await undo(page);
  expect(await styles(page, "fontFamily")).toEqual([""]);
  await expect(page.locator(".rs-bar").getByRole("button", { name: /Undo/ })).toBeDisabled();

  // Save includes a font that is still being typed.
  await text.getByLabel("Font family").pressSequentially("Courier");
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.locator(".rs-dirty")).toHaveText("Saved");
  expect((await onDisk()).bands[0]!.elements.map((item) => item.props.font)).toEqual(Array(10).fill("Courier"));
});

test("the colour palette sets text, fill and border from HEX, RGB, recent colours and swatches", async ({ page }) => {
  const { element, all, saved } = await openNative(page);
  const color = await palette(page, "Color");
  await expect(color.getByText("Select an object to color it.")).toBeVisible();
  await all();
  const hex = color.getByLabel("HEX");
  await expect(hex).toHaveAttribute("placeholder", "Mixed");
  await hex.fill("nonsense");
  await hex.press("Enter");
  await expect(color.getByRole("alert")).toContainText("#1A2B3C");
  await hex.fill("abc");
  await hex.press("Enter");
  await expect(color.getByRole("alert")).toHaveCount(0);
  await expect(hex).toHaveValue("#AABBCC");
  await color.getByRole("radio", { name: "Fill" }).click();
  await expect(hex).toHaveValue("");
  await color.getByRole("button", { name: "#AABBCC" }).click();
  await color.getByLabel("G", { exact: true }).fill("0");
  await color.getByLabel("G", { exact: true }).press("Enter");
  await expect(hex).toHaveValue("#AA00CC");
  await expect(element("t3")).toHaveCSS("background-color", "rgb(170, 0, 204)");

  const swatches = await palette(page, "Swatches");
  await swatches.getByRole("button", { name: "Keep this color" }).click();
  await expect(swatches.getByRole("button", { name: "#AA00CC" })).toBeVisible();
  await expect(swatches.getByRole("button", { name: "Keep this color" })).toBeDisabled();
  // Values in the file that are no colours are left out.
  await expect(swatches.getByRole("button", { name: "odd" })).toHaveCount(0);
  await swatches.getByRole("radio", { name: "Border" }).click();
  await swatches.getByRole("button", { name: "brand" }).click();
  const { styleTokens, bands } = await saved();
  expect(styleTokens.swatches).toEqual(["#aa00cc"]);
  for (const { props } of bands[0]!.elements) expect(props).toMatchObject({ color: "#aabbcc", background: "#aa00cc", borderColor: "#16233d", borderWidth: 0.3 });
});

test("a saved style gives other objects the same look and stays in the report", async ({ page }) => {
  const { element, saved } = await openNative(page);
  await element("t0").click();
  await (await openSection(page, "Text")).getByRole("button", { name: "Bold" }).click();
  const look = await palette(page, "Styles");
  await look.getByLabel("Styles of this report: Name").fill("Total");
  await look.getByRole("button", { name: "Add selection" }).click();
  await element("t1").click();
  await element("t2").click({ modifiers: ["Shift"] });
  await look.getByRole("button", { name: "Total", exact: true }).click();
  await expect(element("t1")).toHaveCSS("font-weight", "700");
  await expect(element("t1")).toHaveCSS("color", "rgb(51, 68, 85)");
  await expect(element("t2")).toHaveCSS("font-weight", "700");
  await expect(element("t3")).not.toHaveCSS("font-weight", "700");
  expect((await saved()).styleTokens.styles).toEqual([{ name: "Total", props: { fontSize: 9, fontWeight: 700, color: "#334455" } }]);
  await look.getByRole("button", { name: "Delete Total" }).click();
  expect((await saved()).styleTokens).not.toHaveProperty("styles");
});

test("a saved piece can be inserted in another report", async ({ page }) => {
  const first = await openNative(page, "source");
  await first.element("t0").click();
  await first.element("t6").click({ modifiers: ["Shift"] });
  await openTab(page, "left", "Add");
  const pieces = await openSection(page, "Reusable pieces");
  await pieces.getByLabel("Reusable pieces: Name").fill("Header");
  await pieces.getByRole("button", { name: "Add selection" }).click();
  await expect(pieces.getByRole("button", { name: "Header", exact: true })).toBeVisible();

  const second = await openNative(page, "target");
  await page.locator('.rs-band[data-band-id="second"]').click({ position: { x: 5, y: 5 } });
  await openTab(page, "left", "Add");
  await (await openSection(page, "Reusable pieces")).getByRole("button", { name: "Header", exact: true }).click();
  await expect(page.locator(".rs-el")).toHaveCount(12);
  await expect(page.locator(".rs-el.on")).toHaveCount(2);
  const { bands } = await second.saved();
  expect(bands[1]!.elements.map(({ box, props }) => [box.x, box.y, props.text])).toEqual([[10, 5, "Word 0"], [42, 20, "Word 6"]]);
  expect(new Set(bands.flatMap((band) => band.elements.map((item) => item.id))).size).toBe(12);
});

test("tools draw report objects at the drawn size and move the page", async ({ page }) => {
  const { element, scale, saved } = await openNative(page);
  const factor = await scale(), band = (await page.locator('.rs-band[data-band-id="first"]').boundingBox())!;
  const at = (mm: number) => mm * factor;
  // The box is drawn over existing objects, which stay where they are.
  await tools(page).getByRole("button", { name: "Draw a box" }).click();
  await drag(page, band.x + at(20), band.y + at(8), at(50), at(30));
  await expect(tools(page).getByRole("button", { name: "Select" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".rs-el.on")).toHaveCount(1);
  await tools(page).getByRole("button", { name: "Draw a line" }).click();
  await drag(page, band.x + at(20), band.y + at(60), at(70), at(1));
  await tools(page).getByRole("button", { name: "Text" }).click();
  await page.mouse.click(band.x + at(20), band.y + at(80));
  await page.locator(".rs-inline-edit").fill("Drawn");
  await page.keyboard.press("Enter");
  await tools(page).getByRole("button", { name: "Draw a box" }).click();
  await page.keyboard.press("Escape");
  await expect(tools(page).getByRole("button", { name: "Select" })).toHaveAttribute("aria-pressed", "true");
  const items = (await saved()).bands[0]!.elements;
  expect(items).toHaveLength(13);
  const [box, line, text] = items.slice(10);
  expect([box!.type, box!.box]).toEqual(["rect", { x: 20, y: 8, width: 50, height: 30 }]);
  expect([line!.type, line!.box]).toEqual(["line", { x: 20, y: 60, width: 70, height: 0.4 }]);
  expect([text!.type, text!.box.x, text!.box.y, text!.props.text]).toEqual(["text", 20, 80, "Drawn"]);
  expect(items[0]!.box).toEqual({ x: 10, y: 5, width: 28, height: 8 });

  await tools(page).getByRole("button", { name: "Move the canvas" }).click();
  const area = page.locator(".rs-canvas-scroll"), start = (await element("t0").boundingBox())!;
  await drag(page, start.x + 5, start.y + 5, 0, -120);
  expect(await area.evaluate((node) => node.scrollTop)).toBeGreaterThan(80);
  await expect(page.locator(".rs-dirty")).toHaveText("Saved");
});

test("the eyedropper colours the selection, and is not offered where the browser has none", async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as Record<string, unknown>).EyeDropper = class { open = async () => ({ sRGBHex: "#0F766E" }); }; });
  const { all, element } = await openNative(page);
  await all();
  await tools(page).getByRole("button", { name: "Pick a color from the screen" }).click();
  await expect(element("t9")).toHaveCSS("color", "rgb(15, 118, 110)");
  await undo(page);
  await expect(element("t9")).toHaveCSS("color", "rgb(17, 24, 39)");
  await page.addInitScript(() => { delete (window as unknown as Record<string, unknown>).EyeDropper; });
  await openNative(page);
  await expect(tools(page).getByRole("button")).toHaveCount(6);
});

const VARS = ":root{--brand:#0f766e;--accent:var(--brand);--space:12px;--channels:0 0% 100%}\n.dark{--brand:#99f6e4}\nbody{margin:0;font:16px/1.5 sans-serif}main{padding:30px}p{height:30px;margin:0 0 6px}";
async function openReact(page: Page) {
  const root = await folder();
  await mkdir(path.join(root, "src"), { recursive: true });
  const files: Record<string, string> = {
    "package.json": JSON.stringify({ name: "colors", scripts: { dev: "vite" }, dependencies: { react: "19", "react-dom": "19", vite: "8" } }),
    "index.html": '<div id="root"></div><script type="module" src="/src/main.tsx"></script>',
    "src/main.tsx": 'import { createRoot } from "react-dom/client"; import App from "./App"; import "./styles.css"; createRoot(document.getElementById("root")!).render(<App />);',
    "src/styles.css": VARS,
    "src/App.tsx": `export default function App() {\n  return (\n    <main>\n${Array.from({ length: 10 }, (_, index) => `      <p className="p${index}">Line ${index}</p>`).join("\n")}\n    </main>\n  );\n}\n`,
  };
  for (const [file, content] of Object.entries(files)) await writeFile(path.join(root, file), content);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Open Existing Project/ }).click();
  await page.getByLabel("Project directory").fill(root);
  await page.getByRole("button", { name: "Analyze project" }).click();
  await page.getByRole("button", { name: "Start local preview" }).click();
  await expect(page.locator('.frame-shell[aria-busy="false"]')).toBeVisible({ timeout: 30_000 });
  return { frame: page.frameLocator('iframe[title="Live preview"]'), source: () => readFile(path.join(root, "src/App.tsx"), "utf8") };
}
const drafts = (page: Page, count: number) => expect(page.locator(`.studio-header[data-draft-count="${count}"]`)).toHaveCount(1);
const settled = async (page: Page) => {
  await expect(page.getByText("Working…", { exact: true })).toHaveCount(0);
  await expect(page.locator("iframe[title='Live preview']")).not.toHaveCSS("pointer-events", "none");
};

test("a colour variable is written as a reference to ten React objects in one step", async ({ page }) => {
  const { frame, source } = await openReact(page);
  await frame.locator(".p0").click();
  await expect(page.getByRole("treeitem", { selected: true })).toHaveCount(1);
  await page.keyboard.press("ControlOrMeta+a");
  await expect(page.getByText("10 objects selected", { exact: true })).toBeVisible();
  const swatches = await palette(page, "Swatches");
  // Only variables that hold a colour, in the value that :root gives them.
  await expect(swatches.getByRole("group", { name: "Swatches" }).getByRole("button")).toHaveCount(2);
  await expect(swatches.getByRole("button", { name: "--brand" })).toHaveCSS("background-color", "rgb(15, 118, 110)");
  await expect(swatches.getByRole("button", { name: "--accent" })).toHaveCSS("background-color", "rgb(15, 118, 110)");
  await swatches.getByRole("button", { name: "--brand" }).click();
  await drafts(page, 1);
  await settled(page);
  for (const index of [0, 9]) await expect(frame.locator(`.p${index}`)).toHaveCSS("color", "rgb(15, 118, 110)");
  await expect(swatches.getByRole("button", { name: "--brand" })).toHaveAttribute("aria-pressed", "true");
  await expect((await palette(page, "Color")).getByLabel("HEX")).toHaveValue("#0F766E");
  await undo(page);
  await drafts(page, 0);
  await settled(page);
  await expect(frame.locator(".p9")).not.toHaveCSS("color", "rgb(15, 118, 110)");

  await (await palette(page, "Swatches")).getByRole("button", { name: "--brand" }).click();
  await drafts(page, 1);
  await settled(page);
  const color = await palette(page, "Color");
  await color.getByLabel("Opacity").fill("50");
  await page.keyboard.press("ControlOrMeta+s");
  await drafts(page, 0);
  expect((await source()).match(/style=\{\{ color: "var\(--brand\)", opacity: 0\.5 \}\}/g)).toHaveLength(10);
});

test("the text and hand tools work on the React canvas", async ({ page }) => {
  const { frame, source } = await openReact(page);
  await tools(page).getByRole("button", { name: "Text" }).click();
  await frame.locator(".p3").click();
  const editor = frame.locator('textarea[data-uiux-overlay="text"]');
  await expect(editor).toBeFocused();
  await editor.fill("Changed");
  await page.keyboard.press("Enter");
  await drafts(page, 1);
  await settled(page);
  await tools(page).getByRole("button", { name: "Move the canvas" }).click();
  const bounds = (await frame.locator(".p5").boundingBox())!;
  await drag(page, bounds.x + 20, bounds.y + 5, 60, 40);
  await drafts(page, 1);
  await frame.locator(".p5").click();
  await page.keyboard.press("Escape");
  await expect(tools(page).getByRole("button", { name: "Select" })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("ControlOrMeta+s");
  await drafts(page, 0);
  expect(await source()).toContain('<p className="p3">Changed</p>');
});

async function openYrf(page: Page) {
  const file = path.join(await folder(), "colors.yrf");
  const document = JSON.parse(await readFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), "utf8"));
  await writeFile(file, JSON.stringify(document, null, 2));
  await openReportFile(page, file);
  await expect(page.locator(".yrf-page")).toBeVisible();
  return file;
}

test(".yrf objects take colours from the file, and tools add supported objects", async ({ page }) => {
  await openYrf(page);
  const objects = page.locator(".yrf-object"), count = await objects.count();
  await page.locator(".yrf-canvas-scroll").focus();
  await tools(page).getByRole("button", { name: "Draw a box" }).click();
  const band = (await page.locator(".yrf-band").first().boundingBox())!;
  await drag(page, band.x + band.width * 0.6, band.y + 4, 80, Math.min(30, band.height / 2));
  await expect(objects).toHaveCount(count + 1);
  await expect(page.locator(".yrf-object.on")).toHaveCount(1);
  const drawn = (await page.locator(".yrf-object.on").boundingBox())!;
  expect(Math.abs(drawn.width - 80)).toBeLessThan(2);
  const color = await palette(page, "Color");
  await color.getByRole("radio", { name: "Fill" }).click();
  await color.getByLabel("HEX").fill("#0f766e");
  await color.getByLabel("HEX").press("Enter");
  await expect((await palette(page, "Swatches")).getByRole("button", { name: "#0F766E" })).toHaveAttribute("aria-pressed", "true");
  await page.locator(".yrf-canvas-scroll").focus();
  await undo(page);
  await expect(dock(page).getByRole("button", { name: "#0F766E" })).toHaveCount(0);
  await undo(page);
  await expect(objects).toHaveCount(count);
});

test("palettes keep their order and the open one in every editor", async ({ page }) => {
  await openNative(page);
  const names = () => dock(page).locator(".ui-dock-tabs button").allInnerTexts();
  expect(await names()).toEqual(["Color", "Swatches", "Styles"]);
  await expect(dock(page).locator(".ui-dock-body")).toHaveCount(0);
  const color = dock(page).getByRole("button", { name: "Color", exact: true });
  await color.focus();
  await page.keyboard.press("Alt+ArrowRight");
  expect(await names()).toEqual(["Swatches", "Color", "Styles"]);
  await color.click();
  await openYrf(page);
  expect(await names()).toEqual(["Swatches", "Color"]);
  await expect(dock(page).getByRole("button", { name: "Color", exact: true })).toHaveAttribute("aria-expanded", "true");
});
