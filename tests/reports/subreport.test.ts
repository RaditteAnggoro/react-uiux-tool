import assert from "node:assert/strict";
import test from "node:test";
import { appendReportSections } from "../../src/reports/core/subreport.js";
import { buildTemplate } from "../../src/reports/index.js";
import type { ReportDocumentV1 } from "../../src/reports/core/types.js";

const report = (styleTokens: Record<string, unknown>): ReportDocumentV1 => ({ ...(buildTemplate("blank") as ReportDocumentV1), styleTokens });

test("linked reports may keep different swatches and saved styles", () => {
  const joined = appendReportSections(
    report({ colors: { brand: "#111111" }, swatches: ["#111111", "#222222"], styles: [{ name: "Total", props: { fontSize: 12 } }] }),
    report({ colors: { brand: "#111111" }, swatches: ["#222222", "#333333"], styles: [{ name: "Total", props: { fontSize: 9 } }, { name: "Note", props: { italic: true } }] }),
  );
  assert.deepEqual(joined.styleTokens, {
    colors: { brand: "#111111" },
    swatches: ["#111111", "#222222", "#333333"],
    // The style of the report that includes the other one wins.
    styles: [{ name: "Total", props: { fontSize: 12 } }, { name: "Note", props: { italic: true } }],
  });
});

test("linked reports with different design tokens are still refused", () => {
  assert.throws(() => appendReportSections(report({ colors: { brand: "#111111" } }), report({ colors: { brand: "#222222" } })), /Conflicting style token: colors/);
  assert.deepEqual(appendReportSections(report({}), report({})).styleTokens, {});
});
