import type { ReportDocumentV1, ReportElement } from "../../../../src/reports/core/types";
import { isHex, type ColorTarget, type Swatch } from "../../ui/colors";
import { read, write } from "../../ui/panel";
import type { CopiedObject } from "./move-objects";

type Row = Record<string, unknown>;
const isRow = (value: unknown): value is Row => !!value && typeof value === "object" && !Array.isArray(value);
const rows = (value: unknown) => Array.isArray(value) ? value.filter(isRow) : [];

const TEXT_TYPES = new Set(["text", "field", "table", "crosstab", "pageNumber"]);
export const holdsText = (element: ReportElement) => TEXT_TYPES.has(element.type);
/** The value every object shares, or `null` when they differ. */
export function shared<T>(elements: ReportElement[], pick: (element: ReportElement) => T): T | null {
  const first = pick(elements[0]!);
  return elements.every((element) => pick(element) === first) ? first : null;
}

const lineColor = (element: ReportElement) => element.props.borderColor ?? element.props.color;
const borderColor = (element: ReportElement) => element.props.borderColor ?? (element.type === "rect" ? element.props.color : undefined);
/** The colours that every selected object has. */
export function colorTargets(elements: ReportElement[]): ColorTarget[] {
  if (!elements.length) return [];
  if (elements.every((element) => element.type === "line")) return [{ id: "border", value: shared(elements, lineColor) }];
  return [
    ...(elements.every(holdsText) ? [{ id: "text" as const, value: shared(elements, (element) => element.props.color) }] : []),
    { id: "fill", value: shared(elements, (element) => element.props.background) },
    { id: "border", value: shared(elements, borderColor) },
  ];
}
export function colorPatch(elements: ReportElement[], target: ColorTarget["id"], color: string): Row {
  if (target === "text") return { color };
  if (target === "fill") return { background: color };
  const first = elements[0]!;
  if (elements.every((element) => element.type === "line")) return elements.some((element) => element.props.borderColor !== undefined) ? { borderColor: color } : { color };
  // A border needs a width before its colour shows.
  return { borderColor: color, borderWidth: Number(first.props.borderWidth ?? first.props.strokeWidth ?? 0) || 0.3 };
}

/**
 * Colours of the report: `styleTokens.colors` maps a name to `#rrggbb`, and `styleTokens.swatches` lists the colours
 * the user kept. Report properties hold plain colours, so a swatch is copied and not linked.
 */
export function reportSwatches(document: ReportDocumentV1): Swatch[] {
  const colors = isRow(document.styleTokens.colors) ? Object.entries(document.styleTokens.colors) : [];
  const own = Array.isArray(document.styleTokens.swatches) ? document.styleTokens.swatches : [];
  const known = new Set<string>();
  return [...colors, ...own.map((value) => [String(value).toUpperCase(), value] as const)].flatMap(([name, value]) => {
    if (!isHex(value) || known.has(value.toLowerCase())) return [];
    known.add(value.toLowerCase());
    return [{ name, value, color: value }];
  }).slice(0, 60);
}
export const withSwatch = (document: ReportDocumentV1, color: string): Row => ({
  ...document.styleTokens, swatches: [...(Array.isArray(document.styleTokens.swatches) ? document.styleTokens.swatches : []), color],
});

export const STYLE_PROPS = ["font", "fontSize", "fontWeight", "italic", "underline", "strike", "list", "color", "align", "lineHeight", "letterSpacing", "background", "borderColor", "borderWidth", "lineStyle"] as const;
export interface SavedStyle { name: string; props: Row }
const plain = (value: unknown) => ["string", "number", "boolean"].includes(typeof value);
/** Styles kept in the report, in `styleTokens.styles`. The file may come from elsewhere, so only known, plain values are used. */
export const savedStyles = (document: ReportDocumentV1): SavedStyle[] => rows(document.styleTokens.styles).flatMap(({ name, props }) =>
  typeof name === "string" && name.trim() && isRow(props) ? [{ name, props: Object.fromEntries(STYLE_PROPS.filter((key) => plain(props[key])).map((key) => [key, props[key]])) }] : []).slice(0, 60);
export const styleOf = (element: ReportElement): Row => Object.fromEntries(STYLE_PROPS.filter((key) => plain(element.props[key])).map((key) => [key, element.props[key]]));
/** The object looks like the saved one afterwards, so what the style does not have is taken away. */
export const stylePatch = (props: Row): Row => Object.fromEntries(STYLE_PROPS.map((key) => [key, props[key]]));
export const withStyles = (document: ReportDocumentV1, styles: SavedStyle[]): Row => {
  const { styles: _previous, ...others } = document.styleTokens;
  return styles.length ? { ...others, styles } : others;
};

export interface Piece { name: string; objects: CopiedObject[] }
const PIECES = "uiux-report-pieces";
/** Objects the user saved for other reports. They stay in this browser. */
export function savedPieces(): Piece[] {
  try {
    return rows(JSON.parse(read(PIECES) ?? "[]")).flatMap(({ name, objects }) => {
      const kept = rows(objects).filter(({ bandId, element }) => typeof bandId === "string" && isRow(element) && typeof element.id === "string" && isRow(element.props) && isRow(element.box));
      return typeof name === "string" && kept.length ? [{ name, objects: kept as unknown as CopiedObject[] }] : [];
    });
  } catch { return []; }
}
/** False when the browser has no room for them. */
export function keepPieces(pieces: Piece[]): boolean {
  const text = JSON.stringify(pieces);
  write(PIECES, text);
  return read(PIECES) === text;
}
