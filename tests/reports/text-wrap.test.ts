import assert from "node:assert/strict";
import test from "node:test";
import { brokenText, drawOrder, wrappedText } from "../../src/reports/core/text-wrap.js";
import { helveticaWidth } from "../../src/reports/formats/pdf-font.js";
import { buildTemplate, exportReport } from "../../src/reports/index.js";
import { validateReportDocument } from "../../src/reports/core/schema.js";
import { appendReportSections } from "../../src/reports/core/subreport.js";
import { copyObjects, dropObjects, followTexts, offsetObjects } from "../../studio/src/features/report-studio/move-objects.js";
import { outlineOf } from "../../studio/src/features/report-studio/wrap-outline.js";
import type { ReportDocumentV1, ReportElement } from "../../src/reports/core/types.js";

const words = Array.from({ length: 60 }, (_, index) => `word${index}`).join(" ");
const make = (id: string, type: string, box: [number, number, number, number], props: Record<string, unknown> = {}) =>
  ({ id, type, box: { x: box[0], y: box[1], width: box[2], height: box[3] }, props }) as unknown as ReportElement;
const text = (props: Record<string, unknown> = {}) => make("t", "text", [10, 10, 100, 80], { text: words, fontSize: 10, ...props });
const picture = (props: Record<string, unknown>, box: [number, number, number, number] = [50, 20, 20, 20]) => make("i", "image", box, { wrapDistance: [0, 2, 0, 2], ...props });
const mm = (value: string, size = 10) => helveticaWidth(value, size) * 25.4 / 72;
const around = (props: Record<string, unknown>, box?: [number, number, number, number], own: Record<string, unknown> = {}) => {
  const target = text(own), result = wrappedText(target, [target, picture(props, box)])!;
  assert.equal(result.lines.map((line) => line.text.trim()).join(" "), words, "no word may be lost or repeated");
  for (const line of result.lines) assert.ok(mm(line.text) <= line.width + 0.01, `${line.text} is wider than its room`);
  return result;
};
const beside = (lines: { top: number }[], height: number, from = 10, to = 30) => lines.filter((line) => line.top + height > from + 0.01 && line.top < to - 0.01);

test("square text keeps the distance on both sides of an object", () => {
  const { lines, lineHeight, overflows } = around({ textWrap: "square" });
  const rows = beside(lines, lineHeight);
  assert.ok(rows.length >= 8);
  for (const line of rows) assert.ok(line.left + line.width <= 38.001 || line.left >= 61.999);
  assert.ok(rows.some((line) => line.left === 0) && rows.some((line) => line.left === 62));
  assert.ok(lines.some((line) => line.width === 100));
  assert.equal(overflows, false);
});

test("the text can stay on one side, or on the side with more room", () => {
  const sides = (wrapSide: string, x = 50) => {
    const { lines, lineHeight } = around({ textWrap: "square", wrapSide }, [x, 20, 20, 20]);
    return [...new Set(beside(lines, lineHeight).map((line) => line.left))];
  };
  assert.deepEqual(sides("left"), [0]);
  assert.deepEqual(sides("right"), [62]);
  assert.deepEqual(sides("largest", 20), [32]);
  assert.deepEqual(sides("largest", 80), [0]);
});

test("top and bottom leaves the rows beside the object empty", () => {
  const { lines, lineHeight } = around({ textWrap: "topBottom", wrapDistance: [1, 0, 1, 0] });
  assert.equal(beside(lines, lineHeight, 9, 31).length, 0);
  assert.ok(lines.some((line) => line.top < 9) && lines.some((line) => Math.abs(line.top - 31) < 0.01));
});

test("two objects push the same text", () => {
  const target = text(), left = picture({ textWrap: "square" }, [10, 10, 20, 15]), right = picture({ textWrap: "square" }, [90, 10, 20, 15]);
  const { lines } = wrappedText(target, [left, target, right])!;
  assert.deepEqual([lines[0]!.left, lines[0]!.width], [22, 56]);
  assert.equal(lines.map((line) => line.text.trim()).join(" "), words);
});

test("tight follows the outline and through also fills the gap inside it", () => {
  // A triangle that stands on its base leaves more room at its tip.
  const { lines, lineHeight } = around({ textWrap: "tight", wrapPoints: [[0.5, 0], [1, 1], [0, 1]] }, [40, 10, 40, 40]);
  const rows = beside(lines, lineHeight, 0, 40).filter((line) => line.left === 0);
  for (let index = 1; index < rows.length; index += 1) assert.ok(rows[index]!.width < rows[index - 1]!.width);
  // A letter U: the outline is open between its two legs.
  const letter = [[0, 0], [0.1, 0], [0.1, 0.9], [0.9, 0.9], [0.9, 0], [1, 0], [1, 1], [0, 1]];
  const inside = (textWrap: string) => around({ textWrap, wrapPoints: letter }, [30, 10, 60, 40]).lines.filter((line) => line.left > 25 && line.left < 60).length;
  assert.equal(inside("tight"), 0);
  assert.ok(inside("through") > 5);
});

test("each line starts where its alignment puts it", () => {
  for (const align of ["center", "right"]) for (const line of around({ textWrap: "square" }, undefined, { align }).lines) {
    const space = line.width - mm(line.text);
    assert.ok(Math.abs(line.x - line.left - (align === "right" ? space : space / 2)) < 0.01);
  }
});

test("text that needs more height says so and keeps every word", () => {
  const target = make("t", "text", [0, 0, 60, 12], { text: words, fontSize: 10 });
  const result = wrappedText(target, [target, picture({ textWrap: "square" }, [0, 0, 20, 12])])!;
  assert.equal(result.overflows, true);
  assert.equal(result.lines.map((line) => line.text.trim()).join(" "), words);
});

test("only objects in the way change a text", () => {
  const target = text();
  for (const other of [
    picture({}), picture({ textWrap: "front" }), picture({ textWrap: "behind" }), picture({ textWrap: "unknown" }),
    picture({ textWrap: "square" }, [150, 20, 20, 20]), picture({ textWrap: "square", rotation: 30 }), picture({ textWrap: "square", outputHidden: true }),
    make("l", "line", [50, 20, 20, 1], { textWrap: "square" }), make("b", "table", [50, 20, 20, 20], { textWrap: "square" }),
  ]) assert.equal(wrappedText(target, [target, other]), null);
  for (const props of [{ rotation: 10 }, { flowText: true }, { wrap: false }]) {
    const own = text(props);
    assert.equal(wrappedText(own, [own, picture({ textWrap: "square" })]), null);
  }
});

test("an object that covers the whole width moves the text below it, and long words are divided", () => {
  const target = make("t", "text", [0, 0, 30, 60], { text: `short ${"x".repeat(60)} end`, fontSize: 10 });
  const { lines } = wrappedText(target, [target, picture({ textWrap: "square" }, [0, 0, 30, 20])])!;
  assert.equal(lines[0]!.top, 20);
  assert.equal(lines.map((line) => line.text).join("").replace(/\s/g, ""), `short${"x".repeat(60)}end`);
  for (const line of lines) assert.ok(mm(line.text) <= 30.01);
});

test("text that fits is not changed, and longer text goes to the next line", () => {
  const box = make("t", "text", [0, 0, 50, 40], { fontSize: 10 });
  assert.deepEqual(brokenText(box, "  Two  spaces\n\nThird").lines.map((line) => [line.text, Number(line.top.toFixed(2))]), [["  Two  spaces", 0], ["Third", 8.47]]);
  const { lines } = brokenText(box, words);
  assert.ok(lines.length > 5);
  assert.equal(lines.map((line) => line.text).join(" "), words);
});

test("objects behind the text are drawn first and keep their order", () => {
  const list = [text(), picture({ textWrap: "behind" }), make("r", "rect", [0, 0, 1, 1]), make("s", "rect", [0, 0, 1, 1], { textWrap: "behind" })];
  assert.deepEqual(drawOrder(list).map((element) => element.id), ["i", "s", "t", "r"]);
  assert.equal(drawOrder(list.slice(0, 1))[0], list[0]);
});

const report = (elements: ReportElement[], height = 200): ReportDocumentV1 => ({ ...(buildTemplate("blank") as ReportDocumentV1),
  bands: [{ id: "one", kind: "detail", height, elements }, { id: "two", kind: "detail", height: 40, elements: [] }] });
const pdfTexts = (document: ReportDocumentV1) => [...Buffer.from(exportReport(document, "pdf").bytes).toString("latin1").matchAll(/\(((?:[^()\\]|\\.)*)\) Tj/g)].map((match) => match[1]!);

test("long PDF text and field values go to the next line instead of leaving the page", () => {
  const field = make("f", "field", [10, 100, 60, 40], { label: "", fontSize: 10 });
  const document = report([text(), { ...field, bindings: { path: "doc.note" } }]);
  const lines = pdfTexts(document);
  assert.ok(lines.length > 3);
  assert.equal(lines.map((line) => line.trim()).join(" "), words);
  for (const line of lines) assert.ok(mm(line) <= 100.01);
  const values = [...Buffer.from(exportReport(document, "pdf", { doc: { note: words } }).bytes).toString("latin1").matchAll(/\((word[^)]*|\s*word[^)]*)\) Tj/g)].map((match) => match[1]!);
  assert.equal(values.length > lines.length + 3, true);
  // Text that is set to stay on one line does.
  assert.equal(pdfTexts(report([text({ wrap: false })])).length, 1);
});

test("an export says which text does not fit, and only then", () => {
  const warning = (document: ReportDocumentV1, format: "pdf" | "html") => exportReport(document, format).warnings.filter((item) => /height|fit|room/i.test(item)).length;
  const tight = report([make("t", "text", [10, 10, 60, 30], { text: words, fontSize: 10 }), picture({ textWrap: "square" })]);
  for (const format of ["pdf", "html"] as const) {
    assert.equal(warning(tight, format), 1, format);
    assert.equal(warning(report([text(), picture({ textWrap: "square" })]), format), 0, format);
  }
});

test("wrap settings are checked when a report opens", () => {
  const errors = (props: Record<string, unknown>) => validateReportDocument(report([picture(props)])).errors.filter((issue) => issue.code === "INVALID_TEXT_WRAP").length;
  assert.equal(errors({ textWrap: "tight", wrapSide: "largest", wrapDistance: [0, 1, 2, 100], wrapPoints: [[0, 0], [1, 0], [0.5, 1]], wrapAnchor: "t" }), 0);
  for (const props of [{ textWrap: "inline" }, { wrapSide: "top" }, { wrapDistance: [0, 1, 2] }, { wrapDistance: [0, 1, 2, 101] }, { wrapDistance: [0, -1, 0, 0] },
    { wrapPoints: [[0, 0], [1, 1]] }, { wrapPoints: [[0, 0], [1, 0], [2, 1]] }, { wrapPoints: Array.from({ length: 61 }, () => [0, 0]) }, { wrapAnchor: 4 }])
    assert.equal(errors(props), 1, JSON.stringify(props));
});

test("an object that belongs to a text moves with it, also to another section", () => {
  const small = make("t", "text", [10, 10, 40, 10], { text: "Hi" }), tied = make("i", "rect", [30, 12, 10, 5], { wrapAnchor: "t" });
  const free = make("x", "rect", [80, 10, 10, 5]), locked = make("l", "rect", [90, 10, 10, 5], { wrapAnchor: "t", layoutLocked: true });
  const before = report([tied, small, free, locked]);
  const box = (document: ReportDocumentV1, id: string, band = 0) => document.bands[band]!.elements.find((element) => element.id === id)?.box;
  const moved = followTexts(before, offsetObjects(before, ["t"], 5, 7));
  assert.deepEqual([box(moved, "t"), box(moved, "i"), box(moved, "x"), box(moved, "l")],
    [{ x: 15, y: 17, width: 40, height: 10 }, { x: 35, y: 19, width: 10, height: 5 }, free.box, locked.box]);
  assert.deepEqual(moved.bands[0]!.elements.map((element) => element.id), ["i", "t", "x", "l"], "the drawing order stays");
  // Both selected: no double step.
  assert.deepEqual(box(followTexts(before, offsetObjects(before, ["t", "i"], 5, 7)), "i"), { x: 35, y: 19, width: 10, height: 5 });
  const dropped = followTexts(before, dropObjects(before, ["t"], 0, 0, { bandId: "two", offsetY: 0 }).document);
  assert.equal(box(dropped, "i"), undefined);
  assert.deepEqual(box(dropped, "i", 1), tied.box);
  // An object that is too high for the other section keeps its text here as well.
  const high = report([make("t", "text", [10, 10, 40, 10], { text: "Hi" }), make("i", "rect", [30, 0, 10, before.bands[1]!.height + 1], { wrapAnchor: "t" })]);
  assert.deepEqual(dropObjects(high, ["t"], 0, 0, { bandId: "two", offsetY: 0 }), { document: high, refused: true });
  assert.equal(dropObjects(high, ["i"], 0, 0, { bandId: "two", offsetY: 0 }).refused, true);
  // A wider text keeps the object in place.
  const wider = { ...before, bands: before.bands.map((band) => ({ ...band, elements: band.elements.map((element) => element.id === "t" ? { ...element, box: { ...element.box, x: 5, width: 45 } } : element) })) };
  assert.equal(followTexts(before, wider), wider);
});

test("copies and linked reports keep an object with its own text", () => {
  const document = report([make("t", "text", [10, 10, 40, 10], { text: "Hi" }), make("i", "rect", [30, 12, 10, 5], { wrapAnchor: "t" })]);
  const both = copyObjects(document, ["t", "i"], "a").document.bands[0]!.elements;
  assert.equal(both[3]!.props.wrapAnchor, both[2]!.id);
  assert.equal(copyObjects(document, ["i"], "a").document.bands[0]!.elements[2]!.props.wrapAnchor, undefined);
  const joined = appendReportSections(report([]), document).bands.flatMap((band) => band.elements);
  assert.equal(joined.find((element) => element.type === "rect")!.props.wrapAnchor, joined.find((element) => element.type === "text")!.id);
});

test("an image outline encloses the visible pixels, and an opaque image has none", () => {
  assert.equal(outlineOf(() => 255, 100, 50), null);
  assert.equal(outlineOf(() => 0, 100, 50), null);
  // A triangle that is widest at the bottom.
  const inside = (x: number, y: number) => Math.abs(x + 0.5 - 50) <= (y + 1) / 2;
  const points = outlineOf((x, y) => inside(x, y) ? 255 : 0, 100, 100)!;
  assert.ok(points.length >= 3 && points.length <= 60);
  const at = (level: number) => points.filter(([, y]) => Math.abs(y - level) < 0.08).map(([x]) => x);
  assert.ok(Math.max(...at(0)) - Math.min(...at(0)) < 0.2);
  assert.deepEqual([Math.min(...at(1)), Math.max(...at(1))], [0, 1]);
});
