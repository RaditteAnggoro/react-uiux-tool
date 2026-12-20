import assert from "node:assert/strict";
import test from "node:test";
import { paginateReport } from "../../src/reports/core/pagination.js";
import { bandsInPrintOrder } from "../../src/reports/core/print-layout.js";
import { formatReportDate } from "../../src/reports/core/table.js";
import { TEMPLATE_CATALOG, buildTemplate } from "../../src/reports/core/templates.js";
import type { ReportDocumentV1 } from "../../src/reports/core/types.js";
import { exportReport } from "../../src/reports/formats/export.js";
import { helveticaWidth } from "../../src/reports/formats/pdf-font.js";
import { renderReportHtml } from "../../src/reports/renderers/print-html.js";

interface Line { page: number; left: number; right: number; baseline: number; size: number; text: string }

/** Text lines actually drawn in the PDF, with their position in points. */
function pdfLines(document: ReportDocumentV1, data: Record<string, unknown>): Line[] {
  const pdf = Buffer.from(exportReport(document, "pdf", data).bytes).toString("latin1");
  return [...pdf.matchAll(/stream\n([\s\S]*?)\nendstream/g)].flatMap((stream, page) =>
    [...stream[1]!.matchAll(/BT \/F([12]) ([\d.]+) Tf (-?[\d.]+) (-?[\d.]+) Td \(((?:\\.|[^\\)])*)\) Tj ET/g)].map((match) => {
      const text = match[5]!.replace(/\\(.)/g, "$1"), size = Number(match[2]), left = Number(match[3]);
      return { page, left, right: left + helveticaWidth(text, size, match[1] === "2"), baseline: Number(match[4]), size, text };
    }).filter((line) => line.text.trim()));
}

function sampleData(document: ReportDocumentV1): Record<string, unknown> {
  const data: Record<string, any> = {};
  const elements = document.bands.flatMap((band) => band.elements);
  for (const element of elements) {
    const path = element.bindings?.path;
    if (element.type !== "table" || typeof path !== "string" || !path) continue;
    const columns = element.props.columns as Array<Record<string, unknown>>;
    data[path] = [1, 2, 3].map((row) => Object.fromEntries(columns.map((column) =>
      [String(column.key), column.align === "right" ? String(row * 1000) : "Isi"])));
  }
  for (const element of elements) {
    const path = element.bindings?.path;
    if (element.type !== "field" || typeof path !== "string" || !path.includes(".")) continue;
    const [dataset, key] = path.split(".") as [string, string];
    if (Array.isArray(data[dataset])) continue;
    (data[dataset] ??= {})[key] = element.props.format === "date" ? "2026-12-20" : element.props.format === "currency" ? "1500000" : "Isi";
  }
  return data;
}

const invoiceData = { invoice: { number: "INV-1", issuedAt: "2026-12-20", total: "1387500" }, lines: [{ description: "Jasa", qty: "2", price: "1000", amount: "2000" }] };

test("invoice fields print the label above the value and share the right edge", () => {
  const document = buildTemplate("invoice");
  const total = document.bands.flatMap((band) => band.elements).find((element) => element.id === "el-total")!;
  const rightEdge = (document.page.margins.left + total.box.x + total.box.width) * 72 / 25.4;
  const lines = pdfLines(document, invoiceData);
  const label = lines.find((line) => line.text === "TOTAL")!;
  const value = lines.find((line) => line.text === "1.387.500,00")!;
  assert.ok(label.baseline - value.baseline >= value.size * 0.8, "label and value need separate lines");
  assert.ok(Math.abs(label.right - rightEdge) < 0.1, `label ends at ${label.right}, expected ${rightEdge}`);
  assert.ok(Math.abs(value.right - rightEdge) < 0.1, `value ends at ${value.right}, expected ${rightEdge}`);
});

test("right-aligned table headers end where their values end", () => {
  const document = buildTemplate("invoice");
  const table = document.bands.flatMap((band) => band.elements).find((element) => element.type === "table")!;
  const column = (table.props.columns as Array<Record<string, unknown>>).at(-1)!;
  const lines = pdfLines(document, { lines: [{ [String(column.key)]: "2000" }] });
  const header = lines.find((line) => line.text === column.label)!;
  const value = lines.find((line) => line.text === "2.000,00")!;
  assert.ok(Math.abs(header.right - value.right) < 0.1);
});

test("no template draws text over other text in the PDF", () => {
  for (const { id } of TEMPLATE_CATALOG) {
    const document = buildTemplate(id);
    const lines = pdfLines(document, sampleData(document));
    if (id !== "blank") assert.ok(lines.length > 0, `${id} draws text`);
    lines.forEach((a, index) => {
      for (const b of lines.slice(index + 1)) {
        const across = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const down = Math.min(a.baseline + a.size * 0.72, b.baseline + b.size * 0.72) - Math.max(a.baseline, b.baseline);
        assert.ok(a.page !== b.page || across <= 0.5 || down <= 0.1, `${id}: "${a.text}" overlaps "${b.text}"`);
      }
    });
  }
});

test("Design, Preview and PDF use the same section order without changing the document", () => {
  for (const { id } of TEMPLATE_CATALOG) {
    const document = buildTemplate(id);
    const stored = document.bands.map((band) => band.id);
    const design = bandsInPrintOrder(document.bands).map((band) => band.id);
    const data = sampleData(document);
    const layout = paginateReport(document, { data })[0]!;
    const printed = [...layout.bands].sort((a, b) => a.y - b.y).map((placed) => placed.band.id);
    assert.deepEqual(design.filter((band) => printed.includes(band)), [...new Set(printed)], id);
    const firstPage = renderReportHtml(document, { data }).split("</page>")[0]!;
    const preview = [...firstPage.matchAll(/data-band="([^"]+)"[^>]*top:([\d.]+)mm/g)]
      .sort((a, b) => Number(a[2]) - Number(b[2])).map((match) => match[1]);
    assert.deepEqual(preview, printed, id);
    assert.deepEqual(document.bands.map((band) => band.id), stored);
  }
});

test("HTML fields put the label before the value", () => {
  const html = renderReportHtml(buildTemplate("invoice"), { data: invoiceData });
  assert.match(html, /<span class="el-label">Total<\/span><span class="el-value">1\.387\.500,00<\/span>/i);
});

test("page numbers follow the report locale unless a format is set", () => {
  const texts = (document: ReportDocumentV1) => pdfLines(document, {}).map((line) => line.text);
  assert.ok(texts(buildTemplate("invoice")).includes("Halaman 1 dari 1"));
  const english = buildTemplate("invoice", undefined, "en-US");
  assert.ok(texts(english).includes("Page 1 of 1"));
  english.bands.flatMap((band) => band.elements).find((element) => element.type === "pageNumber")!.props.format = "{page}/{total}";
  assert.ok(texts(english).includes("1/1"));
});

test("date fields match in HTML and PDF, and calendar dates never shift", () => {
  const document = buildTemplate("invoice");
  const printed = pdfLines(document, invoiceData).map((line) => line.text);
  assert.ok(printed.includes("20/12/2026"));
  assert.match(renderReportHtml(document, { data: invoiceData }), />20\/12\/2026</);
  const zone = process.env.TZ;
  try {
    process.env.TZ = "America/Los_Angeles";
    assert.equal(formatReportDate("2026-12-20", "id-ID"), "20/12/2026");
  } finally {
    if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone;
  }
  assert.equal(formatReportDate("bukan tanggal", "id-ID"), "bukan tanggal");
});
