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

test("a report line can stand upright, and has the same colour, thickness and dashes on the canvas and on paper", async ({ page }) => {
  const { scale, saved } = await openNative(page);
  const factor = await scale(), band = (await page.locator('.rs-band[data-band-id="first"]').boundingBox())!;
  await tools(page).getByRole("button", { name: "Draw a line" }).click();
  await drag(page, band.x + 60 * factor, band.y + 40 * factor, factor, 45 * factor);
  const line = page.locator(".rs-el-line"), look = await openSection(page, "Appearance");
  await expect(line).toHaveClass(/\bon\b/);
  await pick(look.locator('input[type="color"]'), "#cc0000");
  await expect(line).toHaveCSS("background-color", "rgb(204, 0, 0)");
  await look.getByLabel("Thickness").fill("1.5");
  await look.getByLabel("Thickness").press("Enter");
  await look.getByLabel("Line style").selectOption("Dashed");
  await expect(line).toHaveCSS("background-image", /^repeating-linear-gradient\(rgb\(204, 0, 0\) 0px/);
  const drawn = (await line.boundingBox())!;
  expect(drawn.width).toBeCloseTo(1.5 * factor, 0);
  expect(drawn.height).toBeCloseTo(45 * factor, 0);
  const only = async () => (await saved()).bands[0]!.elements.at(-1)!;
  expect(await only()).toMatchObject({ type: "line", box: { x: 60, y: 40, width: 1.5, height: 45 }, props: { color: "#cc0000", lineStyle: "dashed" } });

  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(page.frameLocator("iframe").first().locator(".el-line")).toHaveCSS("background-image", /^repeating-linear-gradient\(rgb\(204, 0, 0\) 0px/);
  await page.getByRole("button", { name: "Design", exact: true }).click();
  await line.click();
  // The section is 100 mm high and the page is wide enough, so the turned line keeps its length.
  await (await openSection(page, "Appearance")).getByLabel("Direction").selectOption("Horizontal");
  await expect.poll(async () => (await line.boundingBox())!.width).toBeCloseTo(45 * factor, 0);
  expect((await only()).box).toEqual({ x: 60, y: 40, width: 45, height: 1.5 });
});

/** A picture made in the browser: red on the left, blue on the right, or noise that hardly compresses. */
const picture = async (page: Page, type: string, width: number, height: number, noise = false) => Buffer.from(await page.evaluate(([type, width, height, noise]) => {
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#ff0000"; context.fillRect(0, 0, width / 2, height);
  context.fillStyle = "#0000ff"; context.fillRect(width / 2, 0, width / 2, height);
  if (noise) {
    const pixels = context.getImageData(0, 0, width, height);
    let seed = 7;
    for (let at = 0; at < pixels.data.length; at++) if (at % 4 !== 3) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; pixels.data[at] = seed >>> 24; }
    context.putImageData(pixels, 0, 0);
  }
  return canvas.toDataURL(type).split(",")[1]!;
}, [type, width, height, noise] as const), "base64");
/** Drops files, or pastes them, as the system would. */
const deliver = (target: Locator, kind: "drop" | "paste", files: Array<{ name: string; type: string; bytes: Buffer }>, at = { x: 0, y: 0 }) =>
  target.evaluate((node, { kind, files, at }) => {
    const data = new DataTransfer();
    for (const file of files) data.items.add(new File([Uint8Array.from(atob(file.bytes), (character) => character.charCodeAt(0))], file.name, { type: file.type }));
    if (kind === "paste") { node.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true })); return; }
    for (const name of ["dragover", "drop"]) node.dispatchEvent(new DragEvent(name, { dataTransfer: data, bubbles: true, cancelable: true, clientX: at.x, clientY: at.y }));
  }, { kind, at, files: files.map((file) => ({ ...file, bytes: file.bytes.toString("base64") })) });
const natural = (image: Locator) => image.evaluate((node: HTMLImageElement) => [node.naturalWidth, node.naturalHeight]);

test("pictures go straight to the page: chosen, dropped or pasted, with their own proportions", async ({ page }) => {
  const { scale, saved } = await openNative(page);
  const factor = await scale(), images = page.locator(".rs-el-image");
  const second = page.locator('.rs-band[data-band-id="second"]');
  await page.locator('.rs-band[data-band-id="first"]').click({ position: { x: 5, y: 150 } });
  await openTab(page, "left", "Add");
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Add image", exact: true }).click()]);
  await expect(images).toHaveCount(0);
  await chooser.setFiles({ name: "logo.png", mimeType: "image/png", buffer: await picture(page, "image/png", 192, 96) });
  await expect(images).toHaveCount(1);
  await expect(images).toHaveClass(/\bon\b/);

  // A section of 30 mm holds a tall picture completely.
  const from = (await second.boundingBox())!;
  await deliver(second, "drop", [{ name: "tall.webp", type: "image/webp", bytes: await picture(page, "image/webp", 400, 800) }], { x: from.x + 40 * factor, y: from.y + 5 * factor });
  await expect(images).toHaveCount(2);
  await page.locator(".rs-page").click({ position: { x: 3, y: 3 } });
  await expect(page.locator(".rs-el.on")).toHaveCount(0);
  await deliver(page.locator(".rs-canvas"), "paste", [{ name: "image.png", type: "image/png", bytes: await picture(page, "image/png", 96, 96) }]);
  await expect(images).toHaveCount(3);
  await undo(page);
  await expect(images).toHaveCount(2);

  const [first, other] = (await saved()).bands.map((band) => band.elements.filter((item) => item.type === "image"));
  expect(first).toHaveLength(1);
  expect(first![0]).toMatchObject({ box: { x: 8, y: 8, width: 50.8, height: 25.4 }, props: { alt: "logo.png" } });
  expect(other![0]).toMatchObject({ box: { x: 40, y: 0, width: 15, height: 30 }, props: { alt: "tall.webp" } });
  // A PDF cannot hold WebP.
  expect(String(other![0]!.props.src)).toMatch(/^data:image\/png;base64,/);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export", exact: true }).click()]);
  expect((await readFile((await download.path())!)).toString("latin1").match(/\/Im\d+ Do/g)).toHaveLength(2);
});

test("an empty image frame takes a picture, and other files are refused", async ({ page }) => {
  const { scale } = await openNative(page);
  const factor = await scale(), band = (await page.locator('.rs-band[data-band-id="first"]').boundingBox())!;
  await tools(page).getByRole("button", { name: "Place an image" }).click();
  const [asked] = await Promise.all([page.waitForEvent("filechooser"), drag(page, band.x + 20 * factor, band.y + 40 * factor, 40 * factor, 20 * factor)]);
  expect(asked.isMultiple()).toBe(false);
  const frame = page.locator(".rs-el-image"), size = (await frame.boundingBox())!;
  await expect(frame).toHaveText("LOGO");
  await deliver(frame, "drop", [{ name: "notes.txt", type: "text/plain", bytes: Buffer.from("text") }]);
  await expect(page.locator(".rs-status, .rs-footer, body").getByText("Only PNG, JPEG or WebP images are accepted.").first()).toBeVisible();
  await expect(frame).toHaveText("LOGO");
  const [again] = await Promise.all([page.waitForEvent("filechooser"), frame.dblclick()]);
  await again.setFiles({ name: "stamp.png", mimeType: "image/png", buffer: await picture(page, "image/png", 60, 60) });
  await expect(frame.locator("img")).toHaveAttribute("alt", "stamp.png");
  await expect(page.getByText("Only PNG, JPEG or WebP images are accepted.")).toHaveCount(0);
  expect(await frame.boundingBox()).toEqual(size);
});

test("a picture that is too heavy is made smaller, and a phone photo is stored upright", async ({ page }) => {
  await openNative(page);
  const canvas = page.locator(".rs-canvas"), images = page.locator(".rs-el-image img");
  const heavy = await picture(page, "image/png", 1400, 1000, true);
  expect(heavy.length).toBeGreaterThan(2 * 1024 * 1024);
  await deliver(canvas, "paste", [{ name: "heavy.png", type: "image/png", bytes: heavy }]);
  await expect(images).toHaveCount(1);
  await expect(images).toHaveAttribute("src", /^data:image\/jpeg;base64,/);
  expect((await images.getAttribute("src"))!.length).toBeLessThan(1.4 * 1024 * 1024);
  await undo(page);
  await expect(images).toHaveCount(0);
  // A PDF leaves out a picture of more than 10 million pixels, however small its file is.
  const wide = await picture(page, "image/png", 4000, 3000);
  expect(wide.length).toBeLessThan(2 * 1024 * 1024);
  await deliver(canvas, "paste", [{ name: "wide.png", type: "image/png", bytes: wide }]);
  await expect(images).toHaveCount(1);
  expect(await natural(images)).toEqual([2480, 1860]);

  // The same bytes with an EXIF note that says "turn a quarter to the right".
  const flat = await picture(page, "image/jpeg", 80, 40);
  const exif = Buffer.from("ffe1002245786966000049492a0008000000010012010300010000000600000000000000", "hex");
  await deliver(canvas, "paste", [{ name: "phone.jpg", type: "image/jpeg", bytes: Buffer.concat([flat.subarray(0, 2), exif, flat.subarray(2)]) }]);
  await expect(images).toHaveCount(2);
  const photo = images.last();
  expect(await natural(photo)).toEqual([40, 80]);
  // After a click on a picture, a paste replaces it.
  await photo.click();
  await deliver(canvas, "paste", [{ name: "small.png", type: "image/png", bytes: await picture(page, "image/png", 30, 10) }]);
  await expect.poll(() => natural(photo)).toEqual([30, 10]);
  await expect(images).toHaveCount(2);
  await undo(page);
  await expect.poll(() => natural(photo)).toEqual([40, 80]);
  // The stored file has no note any more, so every reader shows it upright.
  expect(Buffer.from((await photo.getAttribute("src"))!.split(",")[1]!, "base64").includes(Buffer.from([0x12, 0x01, 0x03, 0x00]))).toBe(false);
});

test("a paste adds what was copied last, a picture or report objects, and large pictures stay apart", async ({ page }) => {
  const { element, saved } = await openNative(page);
  const canvas = page.locator(".rs-canvas"), images = page.locator(".rs-el-image"), texts = page.locator(".rs-el-text");
  const copy = async () => {
    await element("t0").click({ button: "right" });
    await page.getByRole("menu").getByRole("menuitem", { name: /^Copy/ }).click();
    await expect(page.getByRole("menu")).toHaveCount(0);
  };
  await copy();
  const bytes = await picture(page, "image/png", 2000, 1000);
  await deliver(canvas, "paste", ["a.png", "b.png", "c.png"].map((name) => ({ name, type: "image/png", bytes })));
  await expect(images).toHaveCount(3);
  await expect(texts).toHaveCount(10);
  const boxes = (await saved()).bands[0]!.elements.filter((item) => item.type === "image").map(({ box }) => `${box.x} ${box.y}`);
  expect(new Set(boxes).size).toBe(3);
  await undo(page);
  await expect(images).toHaveCount(0);

  // The menu replaces what is on the clipboard, as the shortcut does, so an older picture is not pasted.
  await page.evaluate(() => window.addEventListener("paste", (event) => { document.body.dataset.pasted = [...event.clipboardData!.types].join(); }, true));
  await copy();
  await page.keyboard.press("ControlOrMeta+v");
  await expect(texts).toHaveCount(11);
  await expect(images).toHaveCount(0);
  await expect(page.locator("body")).toHaveAttribute("data-pasted", "application/x-uiux-objects");
});

const palettes = (page: Page, name: string) => openTab(page, "left", "Add").then(() => page.locator(".rs-palette").getByRole("button", { name, exact: true }));
test("a page number goes to the footer that prints on every page, and its text can be changed", async ({ page }) => {
  const { saved } = await openNative(page);
  await page.locator('.rs-band[data-band-id="first"]').click({ position: { x: 5, y: 150 } });
  await (await palettes(page, "Page number")).click();
  const number = page.locator(".rs-el-pageNumber");
  await expect(number).toHaveText("Halaman 1 dari 1");
  await expect(page.locator(".rs-band-pageFooter").locator(number)).toHaveClass(/\bon\b/);
  await (await openSection(page, "Content and data")).getByLabel("Page number text").fill("{page} / {total}");
  await expect(number).toHaveText("1 / 1");
  // The footer is there now, and the next number takes a free place in it.
  await (await palettes(page, "Page number")).click();
  await expect(number).toHaveCount(2);
  const { bands } = await saved();
  expect(bands).toHaveLength(3);
  expect(bands[2]!.elements.map(({ box, props }) => [box, props.align, props.format])).toEqual([
    [{ x: 128, y: 2, width: 50, height: 5 }, "right", "{page} / {total}"], [{ x: 64, y: 2, width: 50, height: 5 }, "center", undefined]]);
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(page.frameLocator('iframe[title="report-preview"]').locator(".el-page-number")).toHaveText(["1 / 1", "Halaman 1 dari 1"]);
});

test("a signature block gets its own section, moves as one and stays editable", async ({ page }) => {
  const { saved, element } = await openNative(page);
  await (await palettes(page, "3 signatures")).click();
  await expect(page.locator(".rs-el.on")).toHaveCount(12);
  const block = page.locator(".rs-band-summary"), role = block.getByText("Diperiksa oleh", { exact: true });
  await expect(block.getByText("( Nama )")).toHaveCount(3);
  const before = (await role.boundingBox())!, rule = (await block.locator(".rs-el-line").nth(1).boundingBox())!;
  expect(Math.abs(before.x + before.width / 2 - rule.x - rule.width / 2)).toBeLessThan(2);
  // The first double-click opens the group, the second one the text.
  await role.dblclick();
  await role.dblclick();
  await page.locator(".rs-inline-edit").fill("Menyetujui");
  await page.keyboard.press("Enter");
  await expect(block.getByText("Menyetujui", { exact: true })).toBeVisible();

  // In a section that is too low, the section grows with the block.
  await openTab(page, "left", "Add");
  const factor = (await element("t0").boundingBox())!.width / 28;
  await (await palettes(page, "2 signatures")).dragTo(page.locator('.rs-band[data-band-id="second"]'), { targetPosition: { x: 40 * factor, y: 10 * factor } });
  await expect(page.locator(".rs-el.on")).toHaveCount(8);
  const { bands } = await saved() as { bands: Array<Saved["bands"][number] & { kind: string; height: number }> };
  expect(bands.map(({ kind, height, elements }) => [kind, height, elements.length])).toEqual([["detail", 100, 10], ["detail", 46, 8], ["summary", 40, 12]]);
  for (const band of bands.slice(1)) for (const { box } of band.elements) {
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(178.01);
    expect(box.y + box.height).toBeLessThanOrEqual(band.height);
  }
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
