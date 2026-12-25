import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTemplate, exportReport, renderReportHtml } from "../../src/reports/index.js";
import { evaluateExpression } from "../../src/reports/core/expressions.js";
import { amountInWords, fieldSample, printDate, printDateStyle, wordsOf } from "../../studio/src/features/report-studio/field-expressions.js";
import type { ReportElement } from "../../src/reports/core/types.js";

const value = (source: string, context: Parameters<typeof evaluateExpression>[1] = {}) => {
  const result = evaluateExpression(source, { locale: "id-ID", ...context });
  return result.ok ? result.value : `#${result.error}`;
};
const words = (amount: unknown, unit = "") => value(`TERBILANG(x.amount${unit && `, "${unit}"`})`, { datasets: { x: { amount } } });

test("an amount is written in Indonesian words", () => {
  for (const [amount, expected] of [
    [0, "Nol"], [1, "Satu"], [10, "Sepuluh"], [11, "Sebelas"], [12, "Dua belas"], [19, "Sembilan belas"], [20, "Dua puluh"], [21, "Dua puluh satu"],
    [100, "Seratus"], [101, "Seratus satu"], [110, "Seratus sepuluh"], [111, "Seratus sebelas"], [999, "Sembilan ratus sembilan puluh sembilan"],
    [1000, "Seribu"], [1001, "Seribu satu"], [2000, "Dua ribu"], [11000, "Sebelas ribu"], [100000, "Seratus ribu"], [101000, "Seratus satu ribu"],
    [1000000, "Satu juta"], [1001000, "Satu juta seribu"], [1500000, "Satu juta lima ratus ribu"], [1000000000, "Satu miliar"],
    ["1234567890123", "Satu triliun dua ratus tiga puluh empat miliar lima ratus enam puluh tujuh juta delapan ratus sembilan puluh ribu seratus dua puluh tiga"],
    ["999999999999999999", "Sembilan ratus sembilan puluh sembilan kuadriliun sembilan ratus sembilan puluh sembilan triliun sembilan ratus sembilan puluh sembilan miliar sembilan ratus sembilan puluh sembilan juta sembilan ratus sembilan puluh sembilan ribu sembilan ratus sembilan puluh sembilan"],
    [-250, "Minus dua ratus lima puluh"], [12.5, "Dua belas koma lima"], [12.05, "Dua belas koma nol lima"], ["0.125", "Nol koma satu tiga"], [-0.001, "Nol"], [1.999, "Dua"],
  ] as const) assert.equal(words(amount), expected, String(amount));
});

test("with a unit the decimals are sen", () => {
  assert.equal(words(1500000, "rupiah"), "Satu juta lima ratus ribu rupiah");
  assert.equal(words("2500.75", "rupiah"), "Dua ribu lima ratus rupiah tujuh puluh lima sen");
  assert.equal(words("2500.10", " rupiah "), "Dua ribu lima ratus rupiah sepuluh sen");
  assert.equal(words(0, "rupiah"), "Nol rupiah");
  assert.equal(words(-1000, "rupiah"), "Minus seribu rupiah");
  assert.equal(value('TERBILANG(SUM(lines.amount), "rupiah")', { datasets: { lines: [{ amount: "0.10" }, { amount: "0.20" }, { amount: 1000 }] } }), "Seribu rupiah tiga puluh sen");
});

test("an amount in a list of rows is the one of the first row, as a field prints it", () => {
  const rows = { invoice: [{ total: 1500000, note: "x" }, { total: 20 }], empty: [] };
  assert.equal(value(amountInWords("invoice.total", "rupiah"), { datasets: rows }), "Satu juta lima ratus ribu rupiah");
  assert.equal(value(amountInWords("SUM(invoice.total)", "rupiah"), { datasets: rows }), "Satu juta lima ratus ribu dua puluh rupiah");
  assert.equal(value(amountInWords("empty.total", "rupiah"), { datasets: rows }), null);
  assert.match(String(value(amountInWords("invoice.note", ""), { datasets: rows })), /^#TERBILANG expects numbers/);
});

test("a missing amount stays empty and a wrong one is reported", () => {
  assert.equal(words(null), null);
  assert.equal(words(undefined), null);
  assert.match(String(words("1.500.000")), /^#TERBILANG expects numbers/);
  assert.match(String(words("1000000000000000000")), /^#TERBILANG expects a number below/);
  assert.match(String(value("TERBILANG()")), /^#TERBILANG expects 1 or 2/);
});

test("TODAY is the calendar day on this computer, also just after midnight", () => {
  for (const now of [new Date(2026, 11, 25, 0, 5), new Date(2026, 11, 25, 23, 55)]) {
    assert.equal(value("TODAY()", { now }), "2026-12-25");
    assert.equal(value("FORMAT_DATE(TODAY())", { now }), "25/12/2026");
    assert.equal(value(printDate("long"), { now }), "25 Desember 2026");
    assert.equal(value(printDate("full"), { now }), "Jumat, 25 Desember 2026");
    assert.equal(value(printDate("long"), { now, locale: "en-US" }), "December 25, 2026");
  }
  assert.equal(value('FORMAT_DATE("2026-01-02", "dd/MM/yyyy")'), "02/01/2026", "an unknown style keeps the usual form");
  assert.equal(value('FORMAT_DATE("soon", "long")'), "soon");
  assert.match(String(value("TODAY(1)")), /^#TODAY expects no arguments/);
});

test("HTML and PDF print the date and the words", () => {
  const report = buildTemplate("blank");
  const field = (id: string, y: number, expression: string): ReportElement => ({ id, type: "field", box: { x: 0, y, width: 170, height: 6 }, props: { label: "", fontSize: 9, expression } });
  report.bands[0]!.elements.push(field("date", 1, printDate("long")), field("words", 9, amountInWords("invoice.total", "rupiah")));
  const data = { invoice: { total: 1250000 } };
  const today = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" }).format(new Date());
  const html = renderReportHtml(report, { data }), pdf = Buffer.from(exportReport(report, "pdf", data).bytes).toString("latin1");
  for (const expected of [today, "Satu juta dua ratus lima puluh ribu rupiah"]) {
    assert.ok(html.includes(`>${expected}<`), expected);
    assert.ok(pdf.includes(`(${expected})`), expected);
  }
});

test("the controls read back what they wrote and leave other formulas alone", () => {
  assert.equal(printDateStyle(printDate("full")), "full");
  assert.equal(printDateStyle("format_date( TODAY() )"), "short");
  assert.equal(printDateStyle("FORMAT_DATE(invoice.date)"), null);
  assert.deepEqual(wordsOf(amountInWords("ROUND(invoice.total, 0)", "rupiah")), { value: "ROUND(invoice.total, 0)", unit: "rupiah" });
  assert.deepEqual(wordsOf(amountInWords("invoice.total", "")), { value: "invoice.total", unit: "" });
  assert.deepEqual(wordsOf(amountInWords("", "ru\"piah")), { value: "", unit: "rupiah" });
  assert.equal(wordsOf("TERBILANG(a) == TERBILANG(b)"), null);
  assert.equal(wordsOf("SUM(lines.amount)"), null);
  const element = (props: Record<string, unknown>, path = ""): ReportElement => ({ id: "f", type: "field", box: { x: 0, y: 0, width: 10, height: 5 }, props, bindings: { path } });
  assert.deepEqual(fieldSample(element({ expression: amountInWords("a.b", "rupiah") }), "id-ID", { a: { b: 5 } }), { text: "Lima rupiah", printed: true });
  assert.deepEqual(fieldSample(element({ expression: amountInWords("a.b", "rupiah") }), "id-ID", undefined), { text: 'TERBILANG(a.b, "rupiah")', printed: false });
  assert.deepEqual(fieldSample(element({ expression: "SUM(a.b)" }), "id-ID", { a: [{ b: 5 }] }), { text: "SUM(a.b)", printed: false }, "a total shows its formula, as before a path");
  assert.deepEqual(fieldSample(element({}, "a.b"), "id-ID", { a: { b: 5 } }), { text: "a.b", printed: false });
});
