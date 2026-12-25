import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTemplate, exportReport, renderReportHtml, validateReportDocument } from "../../src/reports/index.js";
import { dataImage, dataImageKind, reportImage } from "../../src/reports/core/image-source.js";
import { createYrfFromNative } from "../../src/reports/formats/yrf/create.js";
import type { ReportElement } from "../../src/reports/core/types.js";
import { canHoldSample, withSampleValue } from "../../studio/src/features/report-studio/sample-data.js";

const RED = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const png = (base64: string) => `data:image/png;base64,${base64}`;

const signature = (path: string): ReportElement => ({ id: "signature", type: "image", box: { x: 10, y: 1, width: 30, height: 12 },
  props: { src: png("QUJD"), alt: "Signature" }, bindings: { path } });

test("a picture in the data is base64 with or without its prefix, and its bytes decide the format", () => {
  assert.equal(dataImage(png(RED)), png(RED));
  assert.equal(dataImage(RED), png(RED));
  assert.equal(dataImage(`\n${RED.slice(0, 76)}\r\n${RED.slice(76)}\n`), png(RED), "databases break base64 into lines");
  assert.equal(dataImage(`data:image/jpg;base64,/9j/4AAQ`), "data:image/jpeg;base64,/9j/4AAQ");
  assert.equal(dataImageKind(`data:application/octet-stream;base64,${RED}`), null, "only an image type is accepted");
  for (const value of ["", "JKT-01", 12, null, undefined, [], {}, "https://example.com/a.png", `${RED}"><script>`,
    `data:image/svg+xml;base64,${Buffer.from("<svg/>").toString("base64")}`, `iVBORw0KGgo${"A".repeat(3_000_000)}`]) {
    assert.equal(dataImage(value), null, String(value).slice(0, 40));
  }
});

test("with a data field only the data decides which picture is shown", () => {
  assert.equal(reportImage(signature("branch.signature"), { branch: { signature: RED } }), png(RED));
  assert.equal(reportImage(signature("branches.signature"), { branches: [{ signature: RED }, { signature: "" }] }), png(RED), "a list gives its first row");
  assert.equal(reportImage(signature("branch.signature"), { branch: {} }), "", "the chosen picture may belong to somebody else");
  assert.equal(reportImage(signature("branch.signature"), undefined), "");
  assert.equal(reportImage(signature(""), undefined), png("QUJD"));
});

test("HTML and PDF print the picture of the record and warn when there is none", () => {
  const report = buildTemplate("blank");
  report.bands[0]!.elements.push(signature("branch.signature"));
  assert.equal(validateReportDocument(report).ok, true);
  const data = { branch: { signature: RED } };
  assert.match(renderReportHtml(report, { data }), new RegExp(`<img alt="Signature" src="data:image/png;base64,${RED.replace(/[+/=]/g, "\\$&")}"`));
  const pdf = exportReport(report, "pdf", data);
  assert.match(Buffer.from(pdf.bytes).toString("latin1"), /\/Im1 Do/);
  assert.ok(!pdf.warnings.some((warning) => /image/i.test(warning)), pdf.warnings.join());

  for (const format of ["html", "pdf"] as const) {
    const empty = exportReport(report, format, { branch: { signature: "not a picture" } });
    assert.ok(empty.warnings.some((warning) => /Image signature: branch\.signature has no PNG/.test(warning)), empty.warnings.join());
    assert.ok(!Buffer.from(empty.bytes).toString("latin1").includes(format === "html" ? 'el-image-empty"' : "/Im1 Do"));
  }
});

test("each group prints its own picture, stored once in the PDF", () => {
  const report = buildTemplate("blank");
  report.bands.push(
    { id: "branch-header", kind: "groupHeader", height: 14, groupBy: "branches.code", elements: [{ ...signature("group.logo"), id: "logo" }] },
    { id: "branch-rows", kind: "detail", height: 14, elements: [{ id: "rows", type: "table", box: { x: 0, y: 0, width: 60, height: 14 },
      props: { columns: [{ key: "code", label: "Code", width: 60 }] }, bindings: { path: "branches" } }] },
    { id: "branch-footer", kind: "groupFooter", height: 4, groupBy: "branches.code", elements: [] },
  );
  const rows = ["a", "b", "c"].map((code) => ({ code, logo: code === "c" ? "" : RED }));
  const result = exportReport(report, "pdf", { branches: rows });
  const pdf = Buffer.from(result.bytes).toString("latin1");
  assert.equal(pdf.match(/\/Im1 Do/g)?.length, 2);
  assert.equal(pdf.match(/\/Subtype \/Image \/Width 1 \/Height 1 \/ColorSpace \/DeviceRGB/g)?.length, 1);
  assert.ok(result.warnings.some((warning) => /Image logo: group\.logo .*\(1 place/.test(warning)), result.warnings.join());
});

test("the experimental .yrf output leaves a picture from the data as a placeholder", () => {
  const report = buildTemplate("blank");
  report.bands[0]!.elements.push(signature("branch.signature"));
  const result = createYrfFromNative(report);
  assert.ok(!result.text!.includes("QUJD"), "the chosen picture is not what the report shows");
  assert.ok(result.warnings.some((warning) => warning.includes("placeholders")));
});

test("a sample picture goes to the first row of a list and leaves the other data alone", () => {
  const data = { branch: { name: "Jakarta" }, rows: [{ id: 1 }, { id: 2 }] };
  assert.deepEqual(withSampleValue(data, "branch.logo", "x"), { branch: { name: "Jakarta", logo: "x" }, rows: data.rows });
  assert.deepEqual(withSampleValue(data, "rows.logo", "x"), { branch: data.branch, rows: [{ id: 1, logo: "x" }, { id: 2 }] });
  assert.deepEqual(withSampleValue({}, "a.b.c", "x"), { a: { b: { c: "x" } } });
  assert.deepEqual(data, { branch: { name: "Jakarta" }, rows: [{ id: 1 }, { id: 2 }] });
  assert.deepEqual([canHoldSample("branch.logo"), canHoldSample("branch"), canHoldSample("group.logo"), canHoldSample("a..b"), canHoldSample("a.b c")],
    [true, false, false, false, false]);
});
