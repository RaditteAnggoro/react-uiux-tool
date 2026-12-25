import { asRecord, datasetRows } from "../core/data.js";
import type { ReportElement } from "../core/types.js";
import { helveticaWidth } from "../formats/pdf-font.js";

export interface ChartSeries {
  label: string;
  values: number[];
}

export interface ChartOptions {
  type: "bar" | "line" | "pie";
  labels: string[];
  series: ChartSeries[];
  /** Size of the chart in mm. */
  width: number;
  height: number;
  palette?: string[];
  title?: string;
  /** Of the numbers and of the word for left-out parts. */
  locale?: string;
}

/**
 * One drawing for every output: positions in mm from the top left corner, and text sizes in points.
 * `y` of a text is its baseline.
 */
export type ChartShape =
  | { type: "text"; x: number; y: number; text: string; size: number; color: string; align: "start" | "middle" | "end"; bold?: boolean }
  | { type: "rect"; x: number; y: number; width: number; height: number; color: string }
  | { type: "line"; points: Point[]; width: number; color: string }
  | { type: "area"; points: Point[]; color: string }
  | { type: "dot"; x: number; y: number; radius: number; color: string };
type Point = [number, number];

/** Hues in a fixed order that stay apart for color-blind readers. A part beyond them becomes "Other" instead of a repeated color. */
export const CHART_PALETTE = ["#257DE0", "#F47230", "#00B894", "#F2A600", "#EE7FAC", "#008A17", "#6A4CE2", "#EC4647"];
/** The color of a chart with one series, where color has nothing to tell apart. */
export const CHART_COLOR = "#1D3557";
export const CHART_TYPES = ["bar", "line", "pie"] as const;
const MAX_CATEGORIES = 40;
/** Sums of larger amounts leave the range of a number. Such a chart is left out and reported, since a smaller amount in its place would be wrong. */
const MAX_VALUE = 1e100;
const MM_PER_POINT = 25.4 / 72;
const TITLE = 8;
const LABEL = 6;
const INK = "#374151", MUTED = "#6B7280", GRID = "#E5E7EB", AXIS = "#9CA3AF";
const ROW = LABEL * MM_PER_POINT + 1.2;

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/** The rows a chart takes from the data. Empty for a chart with typed values. */
export const chartPath = (element: ReportElement): string =>
  typeof element.bindings?.path === "string" ? element.bindings.path.trim() : "";

/** Whether all marks have the same color, so that the user can choose it. */
export const hasOneColor = ({ props }: ReportElement): boolean => props.chartType !== "pie" && !(Array.isArray(props.series) && props.series.length > 1);

export function reportChartOptions(element: ReportElement, data?: Record<string, unknown>, locale?: string): ChartOptions {
  const props = element.props;
  const path = chartPath(element);
  const rows = datasetRows(data, path);
  const categoryKey = String(props.categoryKey ?? "label");
  const valueKey = String(props.valueKey ?? "value");
  const number = (value: unknown) => {
    if (typeof value !== "number" && typeof value !== "string") return 0;
    return Number(value) || 0;
  };
  // Typed values never stand in for missing data: a reader cannot tell an example from a result.
  const labels = path ? rows.map(row => String(asRecord(row)[categoryKey] ?? ""))
    : Array.isArray(props.labels) ? props.labels.map(String) : [];
  const series = Array.isArray(props.series) ? props.series.map(asRecord)
    .filter(entry => Array.isArray(entry.values))
    .map(entry => ({ label: typeof entry.label === "string" ? entry.label : "Value", values: (entry.values as unknown[]).map(number) })) : [{
    label: String(props.seriesLabel ?? "Value"),
    values: path ? rows.map(row => number(asRecord(row)[valueKey]))
      : Array.isArray(props.values) ? props.values.map(number) : [],
  }];
  return {
    type: props.chartType === "line" || props.chartType === "pie" ? props.chartType : "bar",
    labels, series, locale,
    width: element.box.width,
    height: element.box.height,
    title: typeof props.title === "string" ? props.title : undefined,
    palette: hasOneColor(element) && typeof props.color === "string" && /^#[0-9a-f]{6}$/i.test(props.color) ? [props.color] : undefined,
  };
}

const textWidth = (text: string, size: number, bold = false) => helveticaWidth(text, size, bold) * MM_PER_POINT;

function shorten(text: string, room: number, size: number, bold = false): string {
  if (textWidth(text, size, bold) <= room) return text;
  const characters = [...text];
  while (characters.length && textWidth(`${characters.join("").trimEnd()}…`, size, bold) > room) characters.pop();
  return characters.length ? `${characters.join("").trimEnd()}…` : "";
}

/** Round steps from below the smallest to above the largest value. */
function axisTicks(minimum: number, maximum: number, count: number): number[] {
  const raw = (maximum - minimum) / count;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * magnitude).find((value) => value >= raw * 0.999999) ?? 10 * magnitude;
  const first = Math.floor(minimum / step + 1e-9), last = Math.ceil(maximum / step - 1e-9);
  return Array.from({ length: last - first + 1 }, (_, index) => Number(((first + index) * step).toPrecision(12)));
}

function numberFormat(locale: string | undefined, options: Intl.NumberFormatOptions): (value: number) => string {
  try {
    const format = new Intl.NumberFormat(locale ?? "en-US", options);
    return (value) => format.format(value);
  } catch {
    return String;
  }
}

/** The largest parts in their own order, with the smaller ones together, so that every part has its own color and name. */
function pieParts(labels: string[], values: number[], room: number, other: string): Array<{ label: string; value: number }> {
  const parts = values.map((value, index) => ({ label: labels[index] ?? "", value: Math.max(0, value), index })).filter((part) => part.value > 0);
  if (parts.length <= room) return parts;
  const kept = new Set([...parts].sort((a, b) => b.value - a.value || a.index - b.index).slice(0, room - 1));
  return [...parts.filter((part) => kept.has(part)), { label: other, value: parts.filter((part) => !kept.has(part)).reduce((sum, part) => sum + part.value, 0) }];
}

/** Places every part of the chart. `limited` tells that some of the data is not drawn. */
export function chartLayout(options: ChartOptions): { shapes: ChartShape[]; limited: boolean } {
  const { width, height, type } = options;
  const indonesian = options.locale?.toLowerCase().startsWith("id") ?? false;
  const palette = options.palette?.length ? options.palette : type !== "pie" && options.series.length === 1 ? [CHART_COLOR] : CHART_PALETTE;
  const shapes: ChartShape[] = [];
  const text = (x: number, y: number, value: string, size: number, color: string, align: "start" | "middle" | "end" = "start", bold?: boolean) => {
    if (value) shapes.push({ type: "text", x, y, text: value, size, color, align, ...(bold ? { bold } : {}) });
  };
  let top = 1, bottom = height - 1;
  if (options.title) {
    text(1, top + TITLE * MM_PER_POINT * 0.8, shorten(options.title, width - 2, TITLE, true), TITLE, INK, "start", true);
    top += TITLE * MM_PER_POINT + 1.6;
  }
  if (bottom - top < 8 || width < 20) return { shapes, limited: true };
  const series = options.series.slice(0, CHART_PALETTE.length).map((entry) => ({ ...entry, values: entry.values.slice(0, MAX_CATEGORIES) }));
  const categories = options.series.reduce((most, entry) => Math.max(most, entry.values.length), options.labels.length);
  const empty = () => { text(width / 2, (top + bottom) / 2, indonesian ? "Tidak ada data" : "No data", LABEL + 1, MUTED, "middle"); return { shapes, limited: false }; };
  if (!categories || !series.length) return empty();
  if (options.series.some((entry) => entry.values.some((value) => Math.abs(value) > MAX_VALUE))) return { shapes, limited: true };

  if (type === "pie") {
    const parts = pieParts(options.labels, options.series[0]!.values, Math.min(CHART_PALETTE.length, Math.floor((bottom - top) / ROW)), indonesian ? "Lainnya" : "Other");
    const total = parts.reduce((sum, part) => sum + part.value, 0);
    if (!total) return empty();
    const percent = numberFormat(options.locale, { style: "percent", maximumFractionDigits: 1 });
    const shares = parts.map((part) => percent(part.value / total));
    const shareWidth = Math.max(...shares.map((share) => textWidth(share, LABEL)));
    // A narrow frame has no place for names beside the pie.
    const room = width - Math.min(bottom - top, width * 0.5) - 11 - shareWidth, named = room >= 4;
    const radius = Math.min(bottom - top, named ? width * 0.5 : width - 2) / 2;
    const names = parts.map((part) => shorten(part.label, room, LABEL));
    const nameWidth = Math.max(0, ...names.map((name) => textWidth(name, LABEL)));
    // The pie and its names stand in the middle together.
    const left = named ? Math.max(1, (width - (2 * radius + 9 + nameWidth + shareWidth)) / 2) : width / 2 - radius;
    const cx = left + radius, cy = (top + bottom) / 2;
    const edge = (turn: number): Point => [cx + radius * Math.sin(turn * Math.PI * 2), cy - radius * Math.cos(turn * Math.PI * 2)];
    const edges: Point[] = [];
    let turn = 0;
    parts.forEach((part, index) => {
      const share = part.value / total, steps = Math.max(2, Math.ceil(share * 120));
      shapes.push({ type: "area", color: palette[index % palette.length]!, points: [[cx, cy], ...Array.from({ length: steps + 1 }, (_, step) => edge(turn + share * step / steps))] });
      edges.push(edge(turn));
      turn += share;
    });
    if (parts.length > 1) for (const point of edges) shapes.push({ type: "line", points: [[cx, cy], point], width: 0.35, color: "#FFFFFF" });
    if (!named) return { shapes, limited: true };
    const first = cy - parts.length * ROW / 2;
    parts.forEach((_, index) => {
      const y = first + index * ROW, x = left + 2 * radius + 4;
      shapes.push({ type: "rect", x, y: y + 0.6, width: 2, height: 2, color: palette[index % palette.length]! });
      text(x + 3, y + 2.35, names[index]!, LABEL, INK);
      text(x + 3 + nameWidth + 2 + shareWidth, y + 2.35, shares[index]!, LABEL, MUTED, "end");
    });
    return { shapes, limited: false };
  }

  const limited = options.series.length > series.length || categories > MAX_CATEGORIES;
  if (series.length > 1) {
    let x = 1, y = bottom - ROW * 0.35, rows = 1;
    const entries = series.map((entry, index) => ({ name: shorten(entry.label, Math.min(45, width - 6), LABEL), color: palette[index % palette.length]! }));
    const placed = entries.map(({ name, color }) => {
      const room = 3 + textWidth(name, LABEL) + 4;
      if (x + room - 4 > width - 1 && x > 1) { x = 1; rows += 1; }
      const spot = { name, color, x, row: rows };
      x += room;
      return spot;
    });
    y -= (rows - 1) * ROW;
    for (const spot of placed) {
      const baseline = y + (spot.row - 1) * ROW;
      shapes.push({ type: "rect", x: spot.x, y: baseline - 1.75, width: 2, height: 2, color: spot.color });
      text(spot.x + 3, baseline, spot.name, LABEL, INK);
    }
    bottom -= rows * ROW + 0.5;
  }
  bottom -= ROW;
  const values = series.flatMap((entry) => entry.values);
  const least = Math.min(0, ...values), most = Math.max(0, ...values);
  if (bottom - top < 5) return { shapes, limited: true };
  const ticks = axisTicks(least, most === least ? least + 1 : most, Math.max(1, Math.min(5, Math.floor((bottom - top) / 6))));
  const largest = Math.max(...ticks.map(Math.abs));
  const format = numberFormat(options.locale, largest >= 1e6 ? { notation: "compact", maximumFractionDigits: 2 } : { maximumFractionDigits: largest < 1 ? 6 : 2 });
  const names = ticks.map(format);
  const left = 2.2 + Math.max(...names.map((name) => textWidth(name, LABEL)));
  const right = width - 1;
  if (right - left < 10) return { shapes, limited: true };
  // Half a line of text stands above the highest tick.
  top += LABEL * MM_PER_POINT * 0.4;
  const lowest = ticks[0]!, highest = ticks.at(-1)!;
  const valueY = (value: number) => bottom - (bottom - top) * (value - lowest) / (highest - lowest);
  ticks.forEach((tick, index) => {
    const y = valueY(tick);
    shapes.push({ type: "line", points: [[left, y], [right, y]], width: tick === 0 ? 0.25 : 0.15, color: tick === 0 ? AXIS : GRID });
    text(left - 1.2, y + LABEL * MM_PER_POINT * 0.35, names[index]!, LABEL, MUTED, "end");
  });

  const count = Math.min(categories, MAX_CATEGORIES), slot = (right - left) / count;
  const labels = options.labels.slice(0, count);
  // A name of up to 12 mm is printed whole, on the place of its neighbors when needed. A longer one is shortened.
  const longest = Math.min(12, Math.max(0, ...labels.map((label) => textWidth(label, LABEL)))) + 1;
  const interval = Math.max(1, Math.ceil(longest / slot));
  labels.forEach((label, index) => {
    if (index % interval) return;
    const room = interval * slot - 0.8, name = shorten(label, room, LABEL), half = textWidth(name, LABEL) / 2;
    const x = Math.max(left + half, Math.min(right - half, left + (index + 0.5) * slot));
    text(x, bottom + LABEL * MM_PER_POINT + 0.6, name, LABEL, INK, "middle");
  });

  const zero = valueY(0);
  series.forEach((entry, seriesIndex) => {
    const color = palette[seriesIndex % palette.length]!;
    if (type === "bar") {
      const bar = Math.min(14, slot * 0.72 / series.length), gap = series.length > 1 && bar > 1.5 ? 0.35 : 0;
      entry.values.forEach((value, index) => {
        const x = left + (index + 0.5) * slot - bar * series.length / 2 + seriesIndex * bar, y = valueY(value);
        if (value) shapes.push({ type: "rect", x, y: Math.min(y, zero), width: bar - gap, height: Math.abs(y - zero), color });
      });
      return;
    }
    const points = entry.values.map((value, index): Point => [left + (index + 0.5) * slot, valueY(value)]);
    if (points.length > 1) shapes.push({ type: "line", points, width: 0.5, color });
    for (const [x, y] of points) shapes.push({ type: "dot", x, y, radius: Math.min(0.8, slot / 3), color });
  });
  return { shapes, limited };
}

/** Deterministic SVG chart for print. No canvas, no runtime dependency. */
export function renderChartSvg(options: ChartOptions): string {
  const { width, height } = options;
  const points = (list: Point[]) => list.map(([x, y]) => `${round(x)},${round(y)}`).join(" ");
  const parts = chartLayout(options).shapes.map((shape) => {
    if (shape.type === "text") return `<text x="${round(shape.x)}" y="${round(shape.y)}" font-size="${round(shape.size * MM_PER_POINT)}"${shape.bold ? ' font-weight="700"' : ""} text-anchor="${shape.align}" fill="${shape.color}">${esc(shape.text)}</text>`;
    if (shape.type === "rect") return `<rect x="${round(shape.x)}" y="${round(shape.y)}" width="${round(shape.width)}" height="${round(shape.height)}" fill="${shape.color}" />`;
    if (shape.type === "line") return `<polyline points="${points(shape.points)}" fill="none" stroke="${shape.color}" stroke-width="${shape.width}" stroke-linejoin="round" />`;
    if (shape.type === "dot") return `<circle cx="${round(shape.x)}" cy="${round(shape.y)}" r="${round(shape.radius)}" fill="${shape.color}" />`;
    return `<path d="M ${shape.points.map(([x, y]) => `${round(x)} ${round(y)}`).join(" L ")} Z" fill="${shape.color}" />`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" height="100%" font-family="Helvetica, Arial, sans-serif" role="img" aria-label="${esc(options.title || "Chart")}">${parts.join("")}</svg>`;
}
