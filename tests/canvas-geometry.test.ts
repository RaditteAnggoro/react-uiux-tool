// Copyright (c) 2026 RA. MIT License.
import assert from "node:assert/strict";
import test from "node:test";
import { clampOffset, groupOffsetRange } from "../studio/src/canvas/geometry.js";
import { contentWidth, copyObjects, dropObjects, offsetObjects } from "../studio/src/features/report-studio/move-objects.js";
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
