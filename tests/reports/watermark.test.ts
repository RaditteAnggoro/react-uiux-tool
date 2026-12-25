import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTemplate, exportReport, renderReportHtml, validateReportDocument } from "../../src/reports/index.js";
import { watermarkLayout } from "../../src/reports/core/watermark.js";
import { createYrfFromNative } from "../../src/reports/formats/yrf/create.js";

const text = (bytes: Uint8Array) => Buffer.from(bytes).toString("latin1");

test("a watermark is as large as its page allows, in both directions", () => {
  const { page } = buildTemplate("blank");
  for (const words of ["A", "DRAFT", "SALINAN TIDAK RESMI", "W".repeat(40)]) {
    for (const direction of ["diagonal", "horizontal"] as const) {
      for (const size of [page, { ...page, width: 60, height: 40 }]) {
        const layout = watermarkLayout({ watermark: { text: words, direction }, page: size })!;
        const height = layout.size * 25.4 / 72;
        const across = direction === "diagonal" ? (layout.width + height * 0.718) / Math.SQRT2 : layout.width;
        assert.ok(across <= size.width * 0.9 + 0.1, `${words} ${direction}: ${across}`);
        assert.ok((direction === "diagonal" ? across : height * 0.718) <= size.height * 0.9 + 0.1);
        assert.ok(layout.size > 0 && layout.size <= 120);
      }
    }
  }
  assert.equal(watermarkLayout({ page }), null);
  assert.equal(watermarkLayout({ page, watermark: { text: "  " } }), null);
});

test("every page of the HTML and the PDF carries the watermark over its content", () => {
  const report = { ...buildTemplate("invoice"), watermark: { text: "COPY <1>", color: "#c0ffee" } };
  assert.equal(validateReportDocument(report).ok, true);
  const data = { lines: Array.from({ length: 120 }, (_, index) => ({ description: `Row ${index}`, quantity: 1, price: 1, amount: 1 })) };
  const html = renderReportHtml(report, { data });
  const pages = html.match(/<page /g)!.length;
  assert.ok(pages > 1);
  assert.equal(html.match(/<div class="watermark"[^>]*rotate\(-45deg\);color:#c0ffee[^>]*>COPY &lt;1&gt;<\/div>\n<\/page>/g)?.length, pages);
  const pdf = text(exportReport(report, "pdf", data).bytes);
  assert.equal(pdf.match(/q \/Multiply gs 0\.753 1\.000 0\.933 rg 0\.7071068 0\.7071068 -0\.7071068 0\.7071068 [\d.]+ [\d.]+ cm\nBT \/F2 [^\n]*\(COPY <1>\) Tj ET\nQ\nendstream/g)?.length, pages);
  assert.equal(pdf.match(/\/ExtGState << \/Multiply/g)?.length, pages);
  assert.ok(!text(exportReport(buildTemplate("invoice"), "pdf").bytes).includes("ExtGState"));
});

test("a watermark has words, a six-digit color and a known direction", () => {
  const valid = (watermark: unknown) => validateReportDocument({ ...buildTemplate("blank"), watermark }).ok;
  assert.equal(valid({ text: "DRAFT" }), true);
  assert.equal(valid({ text: "DRAFT", direction: "horizontal", color: "#ABCDEF" }), true);
  for (const wrong of [null, "DRAFT", {}, { text: "" }, { text: "   " }, { text: "x".repeat(41) }, { text: "A", color: "red" }, { text: "A", color: "#fff;x" }, { text: "A", direction: "up" }, { text: "A", opacity: 1 }]) {
    assert.equal(valid(wrong), false, JSON.stringify(wrong));
  }
});

test("formats without a watermark say so", () => {
  const report = { ...buildTemplate("invoice"), watermark: { text: "DRAFT" } };
  for (const format of ["csv", "xlsx", "docx"] as const) assert.ok(exportReport(report, format).warnings.some((warning) => warning.includes("watermark is not exported")), format);
  assert.ok(createYrfFromNative(report).warnings.includes("The watermark is omitted."));
});
