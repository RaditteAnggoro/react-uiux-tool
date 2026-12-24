import { test, expect } from "./studio-fixture";
import { openReportFile, openSection } from "./panels";
import type { Locator, Page } from "@playwright/test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { buildTemplate, exportReport, serializeReport } from "../../dist/reports/index.js";

const roots = new Set<string>();
test.beforeEach(async ({ page }) => {
  // Without this the folder picker of the computer opens.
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
  const root = await mkdtemp(path.join(os.tmpdir(), "uiux-wrap-"));
  roots.add(root);
  return root;
}

type Item = { id: string; type: string; box: { x: number; y: number; width: number; height: number }; props: Record<string, unknown> };
const PARAGRAPH = Array.from({ length: 14 }, (_, index) => `Sentence ${index} tells how the words go around an object in this report.`).join(" ");
const text = (id: string, box: Item["box"], props = {}): Item => ({ id, type: "text", box, props: { text: PARAGRAPH, fontSize: 10, ...props } });
const rect = (id: string, box: Item["box"], props = {}): Item => ({ id, type: "rect", box, props: { background: "#cbd5e1", ...props } });
const report = (elements: Item[]) => ({ ...(buildTemplate("blank") as object),
  bands: [{ id: "first", kind: "detail", height: 200, elements }, { id: "second", kind: "detail", height: 40, elements: [] }] }) as never;

async function openNative(page: Page, elements: Item[]) {
  const file = path.join(await folder(), "wrap.report.json");
  await writeFile(file, serializeReport(report(elements)));
  await openReportFile(page, file);
  await expect(page.locator(".rs-page")).toBeVisible();
  const element = (id: string) => page.locator(`.rs-el[data-id="${id}"]`);
  return {
    element,
    select: async (id: string) => { await element(id).click(id === "story" ? { position: { x: 4, y: 4 } } : {}); return openSection(page, "Text around object"); },
    saved: async () => {
      await page.locator(".rs-bar").getByRole("button", { name: "Save", exact: true }).click();
      await expect(page.locator(".rs-dirty")).toHaveText("Saved");
      return (JSON.parse(await readFile(file, "utf8")) as { bands: Array<{ id: string; elements: Item[] }> }).bands;
    },
  };
}
/** Where each line starts and where its letters stand, in mm from the corner of `origin`. */
const starts = (lines: Locator, origin: string, width: number) => lines.evaluateAll((nodes, { origin, width }) => {
  const page = nodes[0]!.closest(origin)!.getBoundingClientRect(), scale = page.width / width;
  return nodes.map((node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    const x = range.getClientRects()[0]!.left;
    // An empty inline block stands on the baseline.
    const mark = document.createElement("span");
    mark.style.cssText = "display:inline-block;width:0;height:0";
    node.append(mark);
    const y = mark.getBoundingClientRect().bottom;
    mark.remove();
    return { text: node.textContent!.trim(), x: (x - page.left) / scale, y: (y - page.top) / scale };
  });
}, { origin, width });

test("lines start at the same place in Design, HTML and PDF", async ({ page }) => {
  const diamond = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]];
  const elements = [
    text("left", { x: 5, y: 5, width: 80, height: 85 }),
    rect("square", { x: 30, y: 20, width: 20, height: 15 }, { textWrap: "square" }),
    text("right", { x: 95, y: 5, width: 80, height: 95 }, { align: "right", fontWeight: 700, lineHeight: 1.5, fontSize: 9 }),
    rect("tight", { x: 115, y: 15, width: 30, height: 30 }, { textWrap: "tight", wrapPoints: diamond }),
    text("center", { x: 5, y: 105, width: 170, height: 60 }, { align: "center", letterSpacing: 0.4 }),
    rect("between", { x: 60, y: 112, width: 30, height: 12 }, { textWrap: "topBottom", wrapDistance: [2, 0, 2, 0] }),
  ];
  const source = report(elements) as unknown as { page: { width: number; height: number; margins: { left: number; top: number } } };
  await openNative(page, elements);
  await expect(page.locator(".rs-line").first()).toBeVisible();
  // Design: measured from the text's own box, whose place is known.
  const design = await page.locator(".rs-el").evaluateAll((nodes, items) => nodes.flatMap((node) => {
    const item = items.find((entry) => entry.id === (node as HTMLElement).dataset.id)!, box = node.getBoundingClientRect(), scale = box.width / item.box.width;
    return [...node.querySelectorAll(".rs-line")].map((line) => {
      const range = document.createRange();
      range.selectNodeContents(line);
      const x = range.getClientRects()[0]!.left, mark = document.createElement("span");
      mark.style.cssText = "display:inline-block;width:0;height:0";
      line.append(mark);
      const y = mark.getBoundingClientRect().bottom;
      mark.remove();
      return { text: line.textContent!.trim(), x: item.box.x + (x - box.left) / scale, y: item.box.y + (y - box.top) / scale };
    });
  }), elements);

  const html = await page.context().newPage();
  await html.setContent(Buffer.from(exportReport(source as never, "html").bytes).toString("utf8"));
  const printed = (await starts(html.locator(".el-line"), ".report-page", source.page.width))
    .map((line) => ({ ...line, x: line.x - source.page.margins.left, y: line.y - source.page.margins.top }));

  const pdf = Buffer.from(exportReport(source as never, "pdf").bytes).toString("latin1"), mm = 25.4 / 72;
  const drawn = [...pdf.matchAll(/BT [^\n]*?(-?[\d.]+) (-?[\d.]+) T[dm][^\n]*?\((.*?)\) Tj/g)].map(([, x, y, value]) => ({
    text: value!.trim(), x: Number(x) * mm - source.page.margins.left, y: source.page.height - Number(y) * mm - source.page.margins.top }));

  expect(design.length).toBeGreaterThan(40);
  const order = (lines: typeof design) => [...lines].sort((a, b) => Math.round(a.y - b.y) || a.x - b.x || a.text.localeCompare(b.text));
  for (const [name, other] of [["HTML", printed], ["PDF", drawn]] as const) {
    expect(other.map((line) => line.text).sort(), name).toEqual(design.map((line) => line.text).sort());
    let worst = 0;
    for (const line of design) {
      const near = Math.min(...other.filter((entry) => entry.text === line.text).map((entry) => Math.max(Math.abs(entry.x - line.x), Math.abs(entry.y - line.y))));
      worst = Math.max(worst, near);
    }
    console.log(`${name}: ${order(other as typeof design).length} lines, largest difference ${worst.toFixed(3)} mm`);
    expect(worst, name).toBeLessThanOrEqual(0.5);
  }
  await html.close();
});

test("a wrapped report object is set from the panel, and its outline can be edited", async ({ page }) => {
  const { element, select, saved } = await openNative(page, [
    text("story", { x: 5, y: 5, width: 150, height: 90 }), rect("box", { x: 60, y: 20, width: 40, height: 40 }), rect("turned", { x: 5, y: 120, width: 20, height: 10 }, { rotation: 30 }),
  ]);
  const lines = page.locator(".rs-line"), panel = await select("box"), mode = panel.getByLabel("Text wrapping");
  await expect(mode).toHaveValue("front");
  await expect(lines).toHaveCount(0);
  await expect(mode.locator("option[value=inline]")).toHaveJSProperty("disabled", true);
  await mode.selectOption("square");
  await expect(lines.first()).toBeVisible();
  // No line may enter the box and its distance.
  const inside = () => page.locator(".rs-line").evaluateAll((nodes) => {
    const box = document.querySelector('.rs-el[data-id="box"]')!.getBoundingClientRect();
    return nodes.filter((node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      const line = range.getClientRects()[0]!;
      return line.left < box.right - 1 && line.right > box.left + 1 && line.top < box.bottom - 3 && line.bottom > box.top + 3;
    }).length;
  });
  expect(await inside()).toBe(0);
  // Everything fits, so nothing is marked. In a box that is too low, the text is.
  const mark = page.getByText(/Elements overflow their box/);
  await expect(mark).toHaveCount(0);
  await element("story").click({ position: { x: 4, y: 4 } });
  const height = page.getByRole("spinbutton", { name: "H", exact: true }).or(page.getByLabel("H", { exact: true })).first();
  await height.fill("40");
  await height.press("Enter");
  await expect(mark).toBeVisible();
  await page.getByRole("button", { name: /^Undo/ }).first().click();
  await expect(mark).toHaveCount(0);
  await select("box");
  const both = await lines.count();
  await panel.getByLabel("Text on").selectOption("left");
  await expect(lines).not.toHaveCount(both);
  await page.keyboard.press("Escape");
  await select("box");
  await panel.getByLabel("Left", { exact: true }).fill("10");
  await panel.getByLabel("Left", { exact: true }).press("Enter");

  await mode.selectOption("tight");
  await panel.getByRole("button", { name: "Edit outline" }).click();
  const points = page.locator(".rs-outline-point");
  await expect(points).toHaveCount(4);
  const corner = (await points.first().boundingBox())!, before = await lines.allTextContents();
  await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2);
  await page.mouse.down();
  await page.mouse.move(corner.x + 45, corner.y + 6, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => lines.allTextContents()).not.toEqual(before);
  await page.getByRole("button", { name: "Add a point after 2" }).click({ force: true });
  await expect(points).toHaveCount(5);
  await points.nth(2).focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Delete");
  await expect(points).toHaveCount(4);
  // The object itself did not move or disappear.
  await expect(element("box")).toHaveCount(1);
  let box = (await saved())[0]!.elements.find((item) => item.id === "box")!;
  expect(box.box).toEqual({ x: 60, y: 20, width: 40, height: 40 });
  expect(box.props).toMatchObject({ textWrap: "tight", wrapSide: "left", wrapDistance: [0, 3, 0, 10] });
  expect(box.props.wrapPoints).toHaveLength(4);
  await panel.getByRole("button", { name: "Use the box" }).click();
  await page.keyboard.press("Escape");
  await select("box");
  await mode.selectOption("front");
  await expect(lines).toHaveCount(0);
  box = (await saved())[0]!.elements.find((item) => item.id === "box")!;
  expect(box.props.textWrap).toBeUndefined();
  expect(box.props.wrapPoints).toBeUndefined();

  // A turned object is drawn at an angle, so its middle is the safe place to press.
  await select("turned");
  await expect(mode.locator("option[value=square]")).toHaveJSProperty("disabled", true);
  await expect(panel).toContainText("turn the object back to 0° first");
});

test("an image outline follows its visible pixels", async ({ page }) => {
  await page.goto("/");
  const src = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 120;
    const brush = canvas.getContext("2d")!;
    brush.beginPath();
    brush.moveTo(60, 0); brush.lineTo(120, 120); brush.lineTo(0, 120);
    brush.fill();
    return canvas.toDataURL("image/png");
  });
  const { select, saved } = await openNative(page, [
    text("story", { x: 5, y: 5, width: 150, height: 90 }), { id: "logo", type: "image", box: { x: 60, y: 20, width: 40, height: 40 }, props: { src, textWrap: "tight" } },
  ]);
  const panel = await select("logo");
  await panel.getByRole("button", { name: "Follow the image" }).click();
  await expect(panel.getByRole("button", { name: "Use the box" })).toBeVisible();
  const points = (await saved())[0]!.elements.find((item) => item.id === "logo")!.props.wrapPoints as Array<[number, number]>;
  expect(points.length).toBeGreaterThan(8);
  const width = (from: number, to: number) => { const row = points.filter(([, y]) => y >= from && y <= to).map(([x]) => x); return Math.max(...row) - Math.min(...row); };
  expect(width(0, 0.1)).toBeLessThan(0.2);
  expect(width(0.9, 1)).toBeGreaterThan(0.9);
});

for (const [name, width, height] of [["tall", 45, 90], ["wide", 100, 25]] as const) test(`the outline of a ${name} image reaches its edges`, async ({ page }) => {
  await page.goto("/");
  // An ellipse that touches all four sides.
  const src = await page.evaluate(([w, h]) => {
    const canvas = document.createElement("canvas");
    canvas.width = w * 4; canvas.height = h * 4;
    const brush = canvas.getContext("2d")!;
    brush.ellipse(w * 2, h * 2, w * 2, h * 2, 0, 0, Math.PI * 2);
    brush.fill();
    return canvas.toDataURL("image/png");
  }, [width, height] as const);
  const { select, saved } = await openNative(page, [
    text("story", { x: 5, y: 5, width: 170, height: 150 }), { id: "logo", type: "image", box: { x: 40, y: 20, width, height }, props: { src, textWrap: "tight" } },
  ]);
  const panel = await select("logo");
  await panel.getByRole("button", { name: "Follow the image" }).click();
  await expect(panel.getByRole("button", { name: "Use the box" })).toBeVisible();
  const points = (await saved())[0]!.elements.find((item) => item.id === "logo")!.props.wrapPoints as Array<[number, number]>;
  for (const axis of [0, 1] as const) {
    expect(Math.min(...points.map((point) => point[axis]))).toBeLessThan(0.02);
    expect(Math.max(...points.map((point) => point[axis]))).toBeGreaterThan(0.98);
  }
});

test("an object moves with its text, and new objects take the chosen wrapping", async ({ page }) => {
  const { element, select, saved } = await openNative(page, [text("story", { x: 5, y: 5, width: 100, height: 60 }), rect("box", { x: 40, y: 20, width: 20, height: 15 })]);
  const panel = await select("box");
  await panel.getByLabel("Text wrapping").selectOption("square");
  await panel.getByLabel("Move with").selectOption({ index: 1 });
  await panel.getByRole("button", { name: "Use for new objects" }).click();
  await expect(panel.getByRole("status")).toBeVisible();
  const story = (await element("story").boundingBox())!;
  await page.mouse.move(story.x + 6, story.y + 6);
  await page.mouse.down();
  await page.keyboard.down("Alt");
  await page.mouse.move(story.x + 66, story.y + 46, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.up("Alt");
  const [first] = await saved(), moved = (id: string) => first!.elements.find((item) => item.id === id)!.box;
  expect(moved("story").x).toBeGreaterThan(8);
  expect(moved("box").x - moved("story").x).toBeCloseTo(35, 1);
  expect(moved("box").y - moved("story").y).toBeCloseTo(15, 1);

  await page.getByRole("toolbar", { name: "Tools" }).getByRole("button", { name: "Draw a box" }).click();
  const area = (await page.locator(".rs-page").boundingBox())!;
  await page.mouse.move(area.x + area.width * 0.4, area.y + area.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(area.x + area.width * 0.4 + 60, area.y + area.height * 0.5 + 40, { steps: 5 });
  await page.mouse.up();
  await expect(page.locator(".rs-el")).toHaveCount(3);
  const drawn = (await saved()).flatMap((band) => band.elements).find((item) => !["story", "box"].includes(item.id))!;
  expect(drawn.props).toMatchObject({ textWrap: "square", wrapDistance: [0, 3, 0, 3] });
});

async function openReact(page: Page) {
  const root = await folder();
  await mkdir(path.join(root, "src"), { recursive: true });
  const files: Record<string, string> = {
    "package.json": JSON.stringify({ name: "wrap", scripts: { dev: "vite" }, dependencies: { react: "19", "react-dom": "19", vite: "8" } }),
    "index.html": '<div id="root"></div><script type="module" src="/src/main.tsx"></script>',
    "src/main.tsx": 'import { createRoot } from "react-dom/client"; import App from "./App"; import "./styles.css"; createRoot(document.getElementById("root")!).render(<App />);',
    "src/styles.css": "body{margin:0;font:16px/1.5 sans-serif}main{padding:20px;width:600px}.pic,.photo{width:120px;height:80px;background:#9cf}.row{display:flex}.cell{width:80px;height:40px;background:#fc9}",
    "src/App.tsx": `export default function App() {
  return (
    <main>
      <div className="story"><div className="pic">Pic</div><img className="photo" src="/photo.svg" alt="Photo" /><p className="words">${"Words that go around. ".repeat(20).trim()}</p></div>
      <div className="row"><div className="cell">Cell</div></div>
    </main>
  );
}
`,
  };
  await mkdir(path.join(root, "public"));
  await writeFile(path.join(root, "public/photo.svg"), '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><path d="M0 0h120L0 80z" fill="#247"/></svg>');
  for (const [file, content] of Object.entries(files)) await writeFile(path.join(root, file), content);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Open Existing Project/ }).click();
  await page.getByLabel("Project directory").fill(root);
  await page.getByRole("button", { name: "Analyze project" }).click();
  await page.getByRole("button", { name: "Start local preview" }).click();
  await settled(page);
  return { frame: page.frameLocator('iframe[title="Live preview"]'), source: () => readFile(path.join(root, "src/App.tsx"), "utf8") };
}
const settled = async (page: Page) => {
  await expect(page.locator('.frame-shell[aria-busy="false"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Working…", { exact: true })).toHaveCount(0);
  await expect(page.locator("iframe[title='Live preview']")).not.toHaveCSS("pointer-events", "none");
};
const drafts = (page: Page, count: number) => expect(page.locator(`.studio-header[data-draft-count="${count}"]`)).toHaveCount(1);

test("one wrap choice writes the CSS of a React element as one change", async ({ page }) => {
  const { frame, source } = await openReact(page);
  await frame.locator(".pic").click();
  const panel = await openSection(page, "Text around object"), mode = panel.getByLabel("Text wrapping");
  await expect(mode).toHaveValue("");
  await expect(mode.locator("option[value=through]")).toHaveJSProperty("disabled", true);
  await expect(mode.locator("option[value=tight]")).toHaveJSProperty("disabled", true);
  await mode.selectOption("square");
  await drafts(page, 1);
  await settled(page);
  await expect(frame.locator(".pic")).toHaveCSS("float", "left");
  await expect(frame.locator(".pic")).toHaveCSS("margin-right", "16px");
  await expect(mode).toHaveValue("square");
  await panel.getByLabel("Object at").selectOption("right");
  await drafts(page, 2);
  await settled(page);
  await expect(frame.locator(".pic")).toHaveCSS("float", "right");
  await mode.selectOption("behind");
  await drafts(page, 3);
  await settled(page);
  await expect(frame.locator(".pic")).toHaveCSS("float", "none");
  await expect(frame.locator(".pic")).toHaveCSS("z-index", "-1");
  await page.keyboard.press("ControlOrMeta+z");
  await drafts(page, 2);
  await settled(page);
  await expect(frame.locator(".pic")).toHaveCSS("float", "right");

  await frame.locator(".photo").click();
  await expect(mode.locator("option[value=tight]")).toHaveJSProperty("disabled", false);
  await mode.selectOption("tight");
  await drafts(page, 3);
  await settled(page);
  await expect(frame.locator(".photo")).toHaveCSS("shape-outside", /photo\.svg/);

  await frame.locator(".cell").click();
  await expect(panel).toContainText("a flex or grid container places this object");
  await expect(mode.locator("option[value=square]")).toHaveJSProperty("disabled", true);
  await expect(mode.locator("option[value=front]")).toHaveJSProperty("disabled", false);
  await page.keyboard.press("ControlOrMeta+s");
  await drafts(page, 0);
  expect(await source()).toMatch(/shapeOutside: "url\(\\"\/photo\.svg\\"\)"/);
});

test("a .yrf object goes in front of or behind the text, and the other choices give a reason", async ({ page }) => {
  const file = path.join(await folder(), "wrap.yrf");
  await writeFile(file, await readFile(path.resolve("fixtures/reports/synthetic/yrf/minimal.yrf"), "utf8"));
  await openReportFile(page, file);
  await expect(page.locator(".yrf-page")).toBeVisible();
  await page.locator(".yrf-canvas-scroll").focus();
  const label = (await page.locator(".yrf-object").first().boundingBox())!;
  await page.getByRole("toolbar", { name: "Tools" }).getByRole("button", { name: "Draw a box" }).click();
  await page.mouse.move(label.x + label.width - 6, label.y + 2);
  await page.mouse.down();
  await page.mouse.move(label.x + label.width + 60, label.y + label.height, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator(".yrf-object.on")).toHaveCount(1);
  const panel = await openSection(page, "Text around object"), mode = panel.getByLabel("Text wrapping");
  await expect(mode).toHaveValue("front");
  for (const value of ["square", "topBottom", "tight", "through", "inline"]) await expect(mode.locator(`option[value=${value}]`)).toHaveJSProperty("disabled", true);
  await expect(panel).toContainText("a .yrf file has no known setting");
  await mode.selectOption("behind");
  await expect(mode).toHaveValue("behind");
  await mode.selectOption("front");
  await expect(mode).toHaveValue("front");
});
