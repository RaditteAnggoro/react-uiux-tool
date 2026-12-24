// Copyright (c) 2026 RA. MIT License.
import { bridgeSource } from "../src/server/preview.js";
import assert from "node:assert/strict";
import test from "node:test";
import { alignBoxes, canvasRulesSource, clampOffset, distributeBoxes, groupOffsetRange, guidesFor, HANDLES, lockAxis, resizeFrame, scaleInto, smallestFrame, snapMove, snapResize, unionBox } from "../studio/src/canvas/geometry.js";
import { arrangeObjects, contentWidth, copiedObjects, copyObjects, dropObjects, movableIds, offsetObjects, orderObjects, pasteObjects, resizeObjects } from "../studio/src/features/report-studio/move-objects.js";
import { buildTemplate } from "../src/reports/index.js";
import type { ReportDocumentV1, ReportElement } from "../src/reports/core/types.js";

const text = (id: string, x: number, y: number, width = 30, extra: Partial<ReportElement> = {}): ReportElement => ({
  id, type: "text", box: { x, y, width, height: 8 }, props: { text: id }, ...extra,
});
function report(...bands: Array<{ height: number; elements: ReportElement[] }>): ReportDocumentV1 {
  const document = buildTemplate("blank");
  return { ...document, bands: bands.map((band, index) => ({ id: `band-${index + 1}`, kind: "detail" as const, ...band })) };
}
const boxes = (document: ReportDocumentV1) => Object.fromEntries(document.bands.flatMap((band) =>
  band.elements.map((element) => [element.id, [band.id, element.box.x, element.box.y]])));

test("one offset is limited by the whole group, so spacing never changes", () => {
  const range = groupOffsetRange([{ x: 5, y: 5, width: 30, height: 8 }, { x: 45, y: 5, width: 30, height: 8 }], { width: 178, height: 60 });
  assert.deepEqual(range, { x: { min: -5, max: 103 }, y: { min: -5, max: 47 } });
  assert.equal(clampOffset(-30, range.x), -5);
  assert.equal(clampOffset(400, range.x), 103);
});

test("an object that already sits outside the limits is not pulled in or pushed further out", () => {
  const range = groupOffsetRange([{ x: -4, y: 0, width: 300, height: 90 }], { width: 178, height: 60 });
  assert.deepEqual(range, { x: { min: 0, max: 0 }, y: { min: 0, max: 0 } });
});

test("moving a selection keeps its spacing and stays inside the printable width and section", () => {
  const document = report({ height: 60, elements: [text("a", 5, 5), text("b", 45, 5), text("c", 85, 20)] });
  assert.equal(contentWidth(document), document.page.width - document.page.margins.left - document.page.margins.right);
  assert.deepEqual(boxes(offsetObjects(document, ["a", "b"], -30, 0)), { a: ["band-1", 0, 5], b: ["band-1", 40, 5], c: ["band-1", 85, 20] });
  const right = boxes(offsetObjects(document, ["a", "b"], 500, 500));
  assert.equal((right.b![1] as number) + 30, contentWidth(document));
  assert.equal((right.b![1] as number) - (right.a![1] as number), 40);
  assert.equal(right.b![2], 52);
});

test("dropping on another section changes the owner and keeps the visible position", () => {
  const document = report({ height: 60, elements: [text("a", 5, 40), text("b", 45, 44)] }, { height: 40, elements: [text("c", 0, 0)] });
  const result = dropObjects(document, ["a", "b"], 3, 30, { bandId: "band-2", offsetY: -60 });
  assert.equal(result.refused, false);
  assert.deepEqual(boxes(result.document), { a: ["band-2", 8, 10], b: ["band-2", 48, 14], c: ["band-2", 0, 0] });
  assert.equal(result.bandId, "band-2");
});

test("a section that cannot hold the selection refuses it and leaves the report unchanged", () => {
  const document = report({ height: 60, elements: [text("a", 5, 0), text("b", 5, 50)] }, { height: 20, elements: [] });
  const result = dropObjects(document, ["a", "b"], 0, 60, { bandId: "band-2", offsetY: -60 });
  assert.equal(result.refused, true);
  assert.equal(result.document, document);
});

test("copies include every selected object and get a group of their own", () => {
  const document = report({ height: 60, elements: [
    text("a", 5, 5, 30, { groupId: "g" }), text("b", 45, 5, 30, { groupId: "g" }), text("c", 5, 20, 30, { groupId: "g" }),
  ] }, { height: 30, elements: [text("d", 0, 0)] });
  const pair = copyObjects(document, ["a", "b", "d"], "x1");
  assert.equal(pair.ids.length, 3);
  const all = pair.document.bands.flatMap((band) => band.elements);
  const copies = all.filter((element) => pair.ids.includes(element.id));
  assert.equal(new Set(all.map((element) => element.id)).size, all.length);
  assert.notEqual(copies[0]!.groupId, "g");
  assert.equal(copies[0]!.groupId, copies[1]!.groupId);
  assert.equal(copies[2]!.groupId, undefined);
  assert.equal(pair.document.bands[1]!.elements.length, 2);
  const single = copyObjects(document, ["a"], "x2");
  assert.equal(single.document.bands[0]!.elements.at(-1)!.groupId, undefined);
  let repeated = document, ids = ["a"];
  for (let index = 0; index < 12; index++) ({ document: repeated, ids } = copyObjects(repeated, ids, `stamp${index}`));
  assert.ok(ids[0]!.length <= 64);
});

test("each handle moves only its own edges, and stops before an object gets too small", () => {
  const frame = { x: 10, y: 10, width: 40, height: 20 }, limits = { minWidth: 4, minHeight: 4, left: 0, top: 0, right: 100 };
  const edges = (handle: (typeof HANDLES)[number], dx: number, dy: number) => { const box = resizeFrame(frame, handle, dx, dy, limits); return [box.x, box.y, box.x + box.width, box.y + box.height]; };
  assert.deepEqual(HANDLES.map((handle) => edges(handle, 3, 2)), [
    [13, 12, 50, 30], [10, 12, 50, 30], [10, 12, 53, 30], [10, 10, 53, 30], [10, 10, 53, 32], [10, 10, 50, 32], [13, 10, 50, 32], [13, 10, 50, 30],
  ]);
  assert.deepEqual(edges("nw", 500, 500), [46, 26, 50, 30]);
  assert.deepEqual(edges("nw", -500, -500), [0, 0, 50, 30]);
  assert.deepEqual(edges("e", 500, 0), [10, 10, 100, 30]);
});

test("a shared frame scales every object in proportion and respects the smallest one", () => {
  const boxes = [{ x: 0, y: 0, width: 20, height: 10 }, { x: 30, y: 10, width: 10, height: 10 }], frame = unionBox(boxes);
  assert.deepEqual(boxes.map((box) => scaleInto(box, frame, { x: 10, y: 0, width: 80, height: 40 })), [{ x: 10, y: 0, width: 40, height: 20 }, { x: 70, y: 20, width: 20, height: 20 }]);
  assert.deepEqual(smallestFrame(boxes, frame, 1), { minWidth: 4, minHeight: 2 });
});

test("a moving object snaps to a near edge or centre and shows the distance to it", () => {
  const target = { x: 0, y: 0, width: 30, height: 10 }, box = { x: 50, y: 40, width: 20, height: 10 };
  const near = snapMove(box, -49, 0, [target], 2);
  assert.deepEqual([near.dx, near.snapped], [-50, ["x"]]);
  assert.deepEqual(snapMove(box, -40, 1, [{ ...target, width: 24 }], 2).snapped, []);
  assert.deepEqual(snapMove(box, -49, 0, [target], 2, ["y"]).snapped, []);
  assert.deepEqual(guidesFor({ ...box, x: 0 }, [target], near.snapped), [{ axis: "x", at: 0, gap: 30, gapAt: 25, from: 0, to: 50 }]);
  assert.deepEqual(snapResize(box, "w", -21, 0, [target], 2).dx, -20);
  assert.deepEqual([lockAxis(5, 9, true), lockAxis(9, 5, true), lockAxis(5, 9, false)], [{ dx: 0, dy: 9 }, { dx: 9, dy: 0 }, { dx: 5, dy: 9 }]);
});

test("align and distribute work inside the selection or inside a given frame", () => {
  const boxes = [{ x: 0, y: 0, width: 10, height: 5 }, { x: 80, y: 7, width: 20, height: 5 }, { x: 12, y: 3, width: 10, height: 5 }];
  assert.deepEqual(distributeBoxes(boxes, "x").map((box) => box.x), [0, 80, 40]);
  assert.deepEqual(alignBoxes(boxes, "right").map((box) => box.x), [90, 80, 90]);
  assert.deepEqual(alignBoxes(boxes, "centerH", { x: 0, y: 0, width: 200, height: 50 }).map((box) => box.x), [95, 90, 95]);
});

test("the canvas rules run as plain script text in the preview page", () => {
  const rules = new Function(`${canvasRulesSource()}\nreturn {unionBox,snapMove,resizeFrame,guidesFor};`)() as { snapMove: typeof snapMove; guidesFor: typeof guidesFor };
  const target = { x: 0, y: 0, width: 30, height: 10 }, box = { x: 50, y: 40, width: 20, height: 10 };
  assert.deepEqual(rules.snapMove(box, -49, 1, [target], 2), snapMove(box, -49, 1, [target], 2));
  assert.deepEqual(rules.guidesFor({ ...box, x: 0 }, [target], ["x"]), guidesFor({ ...box, x: 0 }, [target], ["x"]));
});

test("locked report objects stay while the rest is arranged, resized and reordered", () => {
  const document = report({ height: 60, elements: [text("a", 0, 5), text("locked", 50, 20, 30, { props: { text: "locked", layoutLocked: true } }), text("b", 100, 40)] });
  const all = ["a", "locked", "b"];
  assert.deepEqual(movableIds(document, all), ["a", "b"]);
  assert.deepEqual(boxes(arrangeObjects(document, all, { align: "top" }, "selection")), { a: ["band-1", 0, 5], locked: ["band-1", 50, 20], b: ["band-1", 100, 5] });
  assert.deepEqual(boxes(arrangeObjects(document, ["b"], { align: "right" }, "section")).b, ["band-1", contentWidth(document) - 30, 40]);
  const frame = { x: 0, y: 5, width: 130, height: 43 };
  const wider = resizeObjects(document, ["a", "b"], frame, { ...frame, width: 65 }).bands[0]!.elements;
  assert.deepEqual(wider.map((element) => [element.box.x, element.box.width]), [[0, 15], [50, 30], [50, 15]]);
  assert.deepEqual(orderObjects(document, ["a"], true).bands[0]!.elements.map((element) => element.id), ["locked", "b", "a"]);
});

test("pasted report objects get new ids and refuse a section that is too low", () => {
  const document = report({ height: 60, elements: [text("a", 5, 5, 30, { groupId: "g" }), text("b", 45, 5, 30, { groupId: "g" })] }, { height: 5, elements: [] });
  const copied = copiedObjects(document, ["a", "b"]);
  const pasted = pasteObjects(document, copied, "x1", "band-1", 4);
  const added = pasted.document.bands[0]!.elements.slice(2);
  assert.deepEqual(added.map((element) => [element.box.x, element.box.y]), [[9, 9], [49, 9]]);
  assert.equal(new Set(pasted.document.bands[0]!.elements.map((element) => element.id)).size, 4);
  assert.ok(added[0]!.groupId && added[0]!.groupId !== "g" && added[0]!.groupId === added[1]!.groupId);
  assert.equal(pasteObjects(document, copied, "x2", "band-2", 4).refused, true);
});
test("a section keeps one table when objects are copied or pasted", () => {
  const document = report({ height: 60, elements: [text("a", 5, 5), { ...text("rows", 0, 20), type: "table" }] }, { height: 60, elements: [] });
  const copied = copiedObjects(document, ["rows"]);
  assert.equal(pasteObjects(document, copied, "x1", "band-1", 4).refused, true);
  assert.equal(pasteObjects(document, copied, "x2", "band-2", 4).refused, false);
  assert.equal(pasteObjects(document, [...copied, ...copied], "x3", "band-2", 4).refused, true);
  assert.deepEqual(copyObjects(document, ["a", "rows"], "x4"), { document, ids: ["a", "rows"], refused: true });
});
test("the script for the preview frame is valid and carries the shared rules", () => {
  const source = bridgeSource("http://127.0.0.1:4000");
  assert.doesNotThrow(() => new Function(source));
  for (const rule of ["snapMove", "snapResize", "resizeFrame", "alignBoxes", "distributeBoxes"]) assert.match(source, new RegExp(`function ${rule}\\(`));
});
