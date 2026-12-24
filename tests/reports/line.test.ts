import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTemplate, exportReport, renderReportHtml } from "../../src/reports/index.js";
import { lineStroke } from "../../src/reports/core/line.js";
import { createYrfFromNative } from "../../src/reports/formats/yrf/create.js";
import type { ReportDocumentV1, ReportElement } from "../../src/reports/core/types.js";

const line = (id: string, box: ReportElement["box"], props: ReportElement["props"]): ReportElement => ({ id, type: "line", box, props });
const report = (...elements: ReportElement[]): ReportDocumentV1 => {
  const document = buildTemplate("blank");
  document.bands = [{ id: "body", kind: "detail", height: 60, elements }];
  return document;
};
const across = line("across", { x: 10, y: 10, width: 80, height: 2 }, { color: "#FF0000" });
const down = line("down", { x: 10, y: 15, width: 0.4, height: 40 }, { color: "#00FF00", lineStyle: "dashed" });
const pdf = (document: ReportDocumentV1) => Buffer.from(exportReport(document, "pdf").bytes).toString("latin1");
const pt = (mm: number) => (mm * 72 / 25.4).toFixed(2);

test("the box of a line gives its direction and thickness", () => {
  assert.deepEqual(lineStroke(across), { vertical: false, thickness: 2, color: "#FF0000", dash: null });
  const { dash, ...rest } = lineStroke(down);
  assert.deepEqual(rest, { vertical: true, thickness: 0.4, color: "#00FF00" });
  assert.ok(dash && dash[0] > dash[1] && dash[1] > 0);
  assert.equal(lineStroke(line("a", across.box, { color: "red;}", lineStyle: "wavy" })).color, "#CBD5E1");
  assert.equal(lineStroke(line("a", across.box, { lineStyle: "wavy" })).dash, null);
  assert.equal(lineStroke(line("a", across.box, { color: "#111111", borderColor: "#222222" })).color, "#222222");
});

test("PDF draws the colour, thickness, direction and dashes of a line", () => {
  const document = report(across, down), { left, top } = document.page.margins, { height } = document.page;
  const stream = pdf(document);
  // Through the middle of the box, so the ink covers the box as it does on screen.
  const y = pt(height - top - 11), x = pt(left + 10.2);
  assert.ok(stream.includes(`q 1.000 0.000 0.000 RG ${pt(2)} w ${pt(left + 10)} ${y} m ${pt(left + 90)} ${y} l S Q`), stream.slice(0, 900));
  const [on, off] = lineStroke(down).dash!;
  assert.ok(stream.includes(`q 0.000 1.000 0.000 RG ${pt(0.4)} w [${pt(on)} ${pt(off)}] 0 d ${x} ${pt(height - top - 15)} m ${x} ${pt(height - top - 55)} l S Q`), stream.slice(0, 900));
});

test("HTML draws the same line as the PDF", () => {
  const html = renderReportHtml(report(across, down));
  const style = (id: string) => new RegExp(`data-id="${id}" style="([^"]*)"`).exec(html)![1]!;
  assert.match(style("across"), /background:#FF0000$/);
  // Without this a browser prints the page without its lines.
  assert.match(html, /\.band \{[^}]*[; ]print-color-adjust: exact/);
  const [on, off] = lineStroke(down).dash!;
  assert.match(style("down"), new RegExp(`background:repeating-linear-gradient\\(to bottom,#00FF00 0 ${on}mm,transparent ${on}mm ${on + off}mm\\)$`));
});

test("a vertical line stays vertical in a new YRF file", () => {
  const source = createYrfFromNative(report(across, down)).text!;
  const lines = [...source.matchAll(/\{[^{}]*"type":\s*"line"[^{}]*\}/g)].map(([object]) => JSON.parse(object) as Record<string, number>);
  assert.equal(lines.length, 2);
  assert.deepEqual([lines[0]!.y1 === lines[0]!.y2, lines[0]!.x2! > lines[0]!.x1!], [true, true]);
  assert.deepEqual([lines[1]!.x1 === lines[1]!.x2, lines[1]!.y2! > lines[1]!.y1!], [true, true]);
});
