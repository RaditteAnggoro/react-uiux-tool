import assert from "node:assert/strict";
import { test } from "node:test";
import { buildTemplate, validateReportDocument } from "../../src/reports/index.js";
import type { ReportBand, ReportDocumentV1 } from "../../src/reports/core/types.js";
import { addSignatures } from "../../studio/src/features/report-studio/blocks.js";
import { freePictureBox } from "../../studio/src/features/report-studio/move-objects.js";

const report = (bands: ReportBand[], page: Partial<ReportDocumentV1["page"]> = {}): ReportDocumentV1 => {
  const blank = buildTemplate("blank") as ReportDocumentV1;
  return { ...blank, page: { ...blank.page, ...page }, bands };
};
const detail = (height: number): ReportBand => ({ id: "body", kind: "detail", height, elements: [] });

test("a signature block dropped low in a tall section stays within the page", () => {
  const document = report([detail(200), { id: "foot", kind: "pageFooter", height: 10, repeat: true, elements: [] }]);
  const { page } = document, room = page.height - page.margins.top - page.margins.bottom - 10;
  const added = addSignatures(document, 3, "x", { bandId: "body", y: 198 })!;
  const body = added.document.bands[0]!;
  assert.ok(body.height <= room, `${body.height} mm in ${room} mm`);
  for (const { box } of body.elements) assert.ok(box.y >= 0 && box.y + box.height <= body.height);
  assert.equal(validateReportDocument(added.document).ok, true);

  // A section that is higher than that keeps its height, and the report can still be saved.
  const tall = addSignatures(report([detail(265)]), 2, "x", { bandId: "body", y: 263 })!;
  assert.ok(tall.document.bands[0]!.height <= Math.max(265, room + 10));
  assert.equal(validateReportDocument(tall.document).ok, true);

  // With room below, the block stays where it was dropped.
  const low = addSignatures(report([detail(30)]), 2, "x", { bandId: "body", y: 10 })!;
  assert.deepEqual([low.document.bands[0]!.height, low.document.bands[0]!.elements[0]!.box.y], [46, 10]);
});

test("a page without room for a signature block does not get one", () => {
  const margins = { top: 2, right: 2, bottom: 2, left: 2 };
  assert.equal(addSignatures(report([detail(20)], { width: 80, height: 30, margins }), 2, "x"), null);
  assert.equal(addSignatures(report([detail(20)], { width: 80, height: 30, margins }), 2, "x", { bandId: "body", y: 0 }), null);
});

test("pictures that fill the section do not land exactly on each other while there is room", () => {
  const size = { width: 529, height: 264.5 }, room = { width: 178, height: 100 };
  const boxes: Array<ReturnType<typeof freePictureBox>> = [];
  for (let index = 0; index < 3; index++) boxes.push(freePictureBox(size, { x: 8, y: 8 }, room, boxes));
  assert.equal(new Set(boxes.map(({ x, y }) => `${x} ${y}`)).size, 3);
  for (const box of boxes) assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= 178.01 && box.y + box.height <= 100.01);
  // A small one still steps away as before, and one without any room to move is placed all the same.
  assert.deepEqual(freePictureBox({ width: 20, height: 10 }, { x: 8, y: 8 }, room, [{ x: 8, y: 8, width: 5, height: 5 }]), { x: 12, y: 12, width: 20, height: 10 });
  const full = { x: 0, y: 0, width: 100, height: 100 };
  assert.deepEqual(freePictureBox({ width: 500, height: 500 }, { x: 8, y: 8 }, { width: 100, height: 100 }, [full]), full);
});
