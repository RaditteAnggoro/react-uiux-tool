import type { ReportKey } from "./i18n";

/** An `undefined` value removes the property. */
export const STYLE_PRESETS: Record<string, Record<string, unknown>> = {
  body: { fontSize: 10, fontWeight: 400, italic: false, list: undefined, color: "#111827" },
  heading1: { fontSize: 18, fontWeight: 700, italic: false },
  heading2: { fontSize: 14, fontWeight: 600, italic: false },
  list: { fontSize: 10, list: "bullet" },
  caption: { fontSize: 8, fontWeight: 400, color: "#6B7280" },
  muted: { color: "#6B7280" },
  danger: { color: "#B91C1C" },
  highlight: { background: "#FEF3C7" },
  card: { background: "#F8FAFC", borderWidth: 0.3, borderColor: "#CBD5E1" },
  tableHeader: { fontWeight: 600, background: "#F1F5F9" },
};

export const STYLE_NAMES: ReadonlyArray<readonly [string, ReportKey]> = [
  ["body", "presetBody"], ["heading1", "presetHeading1"], ["heading2", "presetHeading2"], ["list", "presetList"],
  ["caption", "presetCaption"], ["muted", "styleMuted"], ["danger", "styleDanger"], ["highlight", "styleHighlight"],
  ["card", "styleCard"], ["tableHeader", "styleTableHeader"],
];
