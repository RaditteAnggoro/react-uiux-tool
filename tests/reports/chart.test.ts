import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildTemplate,
  CHART_PALETTE,
  chartLayout,
  exportReport,
  type ChartOptions,
  renderChartSvg,
  reportChartOptions,
  renderReportHtml,
  validateReportDocument,
} from "../../src/reports/index.js";

test("dashboard template renders a deterministic SVG chart", () => {
  const document = buildTemplate("dashboard");
  assert.equal(validateReportDocument(document).ok, true);
  const html = renderReportHtml(document);
  assert.match(html, /<svg /);
  assert.match(html, /Jan/);
  assert.match(html, /Volume per bulan/);
  assert.equal(html, renderReportHtml(document));
});

test("chart labels are escaped and never become markup", () => {
  const document = buildTemplate("dashboard");
  const chart = document.bands
    .flatMap((band) => band.elements)
    .find((element) => element.type === "chart")!;
  chart.props.labels = ["<b>Q1</b>", "Q2"];
  const html = renderReportHtml(document);
  assert.ok(!html.includes("<b>Q1</b>"));
  assert.match(html, /&lt;b&gt;Q1&lt;\/b&gt;/);
});

test("pie and line charts produce valid SVG geometry", () => {
  const pie = renderChartSvg({
    type: "pie",
    labels: ["A", "B"],
    series: [{ label: "S", values: [3, 1] }],
    width: 100,
    height: 60,
  });
  assert.match(pie, /<path d="M /);
  const line = renderChartSvg({
    type: "line",
    labels: ["A", "B"],
    series: [{ label: "S", values: [3, 1] }],
    width: 100,
    height: 60,
  });
  assert.match(line, /<polyline points=/);
  assert.match(line, /<circle /);
  const signed = renderChartSvg({ type: "bar", labels: ["Gain", "Loss"],
    series: [{ label: "Balance", values: [5, -5] }], width: 140, height: 70 });
  assert.match(signed, />-4<\/text>/, "the axis has round numbers");
  const bars = [...signed.matchAll(/<rect x="[^"]+" y="(\d+(?:\.\d+)?)" width="[^"]+" height="(\d+(?:\.\d+)?)" fill="#1D3557"/g)];
  assert.ok(Number(bars[1]?.[1]) > Number(bars[0]?.[1]));
  assert.equal(bars[1]?.[2], bars[0]?.[2]);
});

const chart = (options: Partial<ChartOptions>): ChartOptions =>
  ({ type: "bar", labels: ["A", "B", "C"], series: [{ label: "S", values: [1, 2, 3] }], width: 120, height: 50, locale: "id-ID", ...options });
const texts = (options: Partial<ChartOptions>) => chartLayout(chart(options)).shapes.flatMap((shape) => shape.type === "text" ? [shape.text] : []);

test("everything a chart draws stays inside its frame", () => {
  const long = Array.from({ length: 40 }, (_, index) => `Kantor cabang nomor ${index}`);
  for (const type of ["bar", "line", "pie"] as const) {
    for (const [width, height] of [[170, 36], [60, 40], [25, 20], [40, 120]] as const) {
      for (const values of [[5, 1, 3], long.map((_, index) => index * 1_234_567), [-4, 0, 0.5], [0.0001, 0.0002, 0]]) {
        const { shapes } = chartLayout(chart({ type, width, height, title: "Penyaluran pembiayaan menurut kantor cabang", labels: values.length > 3 ? long : ["Jakarta", "Bandung", "Surabaya"], series: [{ label: "S", values }] }));
        for (const shape of shapes) {
          const points = "points" in shape ? shape.points : [[shape.x, shape.y]] as const;
          for (const [x, y] of points) assert.ok(x >= 0 && x <= width && y >= 0 && y <= height && Number.isFinite(x + y), `${type} ${width}x${height}: ${JSON.stringify(shape)}`);
        }
      }
    }
  }
});

test("the axis uses round steps in the language of the report", () => {
  assert.deepEqual(texts({ labels: [], series: [{ label: "S", values: [188] }] }), ["0", "50", "100", "150", "200"]);
  assert.ok(texts({ series: [{ label: "S", values: [2_400_000_000] }] }).some((text) => /^2,5\sM$/.test(text)), "id-ID writes miliar as M");
  assert.ok(texts({ locale: "en-US", series: [{ label: "S", values: [2_400_000_000] }] }).includes("2.5B"));
  assert.ok(texts({ locale: "not a locale", series: [{ label: "S", values: [4] }] }).includes("4"));
});

test("a pie names its parts, and small parts beyond the colors become one", () => {
  assert.deepEqual(texts({ type: "pie", labels: ["Lancar", "Macet"], series: [{ label: "S", values: [3, 1] }] }), ["Lancar", "75%", "Macet", "25%"]);
  const many = chartLayout(chart({ type: "pie", labels: "ABCDEFGHIJ".split(""), series: [{ label: "S", values: [1, 20, 20, 20, 20, 20, 20, 2, 20, 3] }] }));
  const colors = many.shapes.flatMap((shape) => shape.type === "rect" ? [shape.color] : []);
  assert.deepEqual(colors, CHART_PALETTE, "every part has its own color");
  const names = many.shapes.flatMap((shape) => shape.type === "text" && shape.align === "start" ? [shape.text] : []);
  assert.deepEqual(names, ["B", "C", "D", "E", "F", "G", "I", "Lainnya"]);
  assert.equal(many.shapes.filter((shape) => shape.type === "area").length, 8);
  assert.deepEqual(texts({ type: "pie", series: [{ label: "S", values: [0, 0, 0] }] }), ["Tidak ada data"]);
});

test("several series have a legend, one series has none", () => {
  const legend = texts({ series: [{ label: "Plafon", values: [1, 2, 3] }, { label: "Realisasi", values: [1, 2, 3] }] });
  assert.ok(legend.includes("Plafon") && legend.includes("Realisasi"));
  assert.ok(!texts({}).includes("S"));
});

test("a chart with a data path never prints its typed values as results", () => {
  const document = buildTemplate("dashboard");
  const element = document.bands.flatMap((band) => band.elements).find((item) => item.type === "chart")!;
  element.bindings = { path: "monthly" };
  element.props = { ...element.props, categoryKey: "month", valueKey: "volume" };
  const missing = renderReportHtml(document);
  assert.ok(!missing.includes(">Jan<") && missing.includes("Tidak ada data"));
  const data = { monthly: [{ month: "Oktober", volume: "7" }, { month: "November", volume: 9 }] };
  const html = renderReportHtml(document, { data }), pdf = Buffer.from(exportReport(document, "pdf", data).bytes).toString("latin1");
  for (const label of ["Oktober", "November", "Volume per bulan"]) assert.ok(html.includes(`>${label}</text>`) && pdf.includes(`(${label})`), label);
});

test("HTML and PDF print the same chart texts and both report data that does not fit", () => {
  const document = buildTemplate("dashboard");
  const element = document.bands.flatMap((band) => band.elements).find((item) => item.type === "chart")!;
  element.props = { chartType: "line", title: "Rows", labels: Array.from({ length: 60 }, (_, index) => `L${index}`), values: Array.from({ length: 60 }, (_, index) => index) };
  const html = [...renderReportHtml(document).matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map((match) => match[1]);
  const pdf = Buffer.from(exportReport(document, "pdf").bytes).toString("latin1");
  assert.ok(html.length > 5);
  for (const text of html) assert.ok(pdf.includes(`(${text})`), text);
  for (const format of ["html", "pdf"] as const) assert.ok(exportReport(document, format).warnings.some((warning) => /exceed the frame or data limit/.test(warning)), format);
});

test("very large amounts keep their proportions, and one that cannot be drawn is reported", () => {
  const chart = (chartType: string, values: unknown[]) => chartLayout(reportChartOptions({
    id: "c", type: "chart", box: { x: 0, y: 0, width: 90, height: 50 }, props: { chartType, categoryKey: "name", valueKey: "amount" }, bindings: { path: "rows" },
  }, { rows: values.map((amount, index) => ({ name: `R${index}`, amount })) }, "id-ID"));
  const texts = ({ shapes }: ReturnType<typeof chartLayout>) => shapes.flatMap((shape) => shape.type === "text" ? [shape.text] : []);
  for (const unit of [1e3, 1e15, 1e21]) {
    const pie = chart("pie", [2 * unit, 4 * unit]);
    assert.ok(texts(pie).includes("33,3%") && texts(pie).includes("66,7%"), `${unit}: ${texts(pie)}`);
    const bars = chart("bar", [2 * unit, String(4 * unit)]).shapes.flatMap((shape) => shape.type === "rect" ? [shape.height] : []);
    assert.equal(bars.length, 2);
    assert.ok(Math.abs(bars[1]! / bars[0]! - 2) < 1e-6, `${unit}: ${bars}`);
    const dots = chart("line", [2 * unit, 4 * unit]).shapes.flatMap((shape) => shape.type === "dot" ? [shape.y] : []);
    assert.ok(dots[0]! - dots[1]! > 5, `${unit}: ${dots}`);
  }
  for (const type of ["pie", "bar", "line"]) for (const amount of ["1e308", "1e999", -1e200]) {
    const { shapes, limited } = chart(type, [1, amount]);
    assert.equal(limited, true, `${type} ${amount}`);
    assert.doesNotMatch(JSON.stringify(shapes), /null|NaN|Infinity/);
  }
  const report = buildTemplate("blank");
  report.bands[0]!.elements.push({ id: "c", type: "chart", box: { x: 0, y: 0, width: 90, height: 50 }, props: { chartType: "pie" }, bindings: { path: "rows" } });
  for (const format of ["html", "pdf"] as const)
    assert.match(exportReport(report, format, { rows: [{ label: "A", value: 1 }, { label: "B", value: 1e200 }] }).warnings.join("\n"), /chart|graphic/i, format);
});
