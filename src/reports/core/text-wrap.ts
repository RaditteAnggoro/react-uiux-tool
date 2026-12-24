import { helveticaWidth } from "../formats/pdf-font.js";
import type { ReportDocumentV1, ReportElement } from "./types.js";

/**
 * Text around objects. Design, HTML and PDF all draw the lines computed here, measured with the Helvetica widths
 * that PDF uses. Everything is in mm; `y` grows downwards.
 */
export const WRAP_MODES = ["front", "behind", "square", "topBottom", "tight", "through"] as const;
export type WrapMode = (typeof WRAP_MODES)[number];
export const WRAP_SIDES = ["both", "left", "right", "largest"] as const;
export type WrapSide = (typeof WRAP_SIDES)[number];
export const MAX_WRAP_POINTS = 60;
export const MAX_WRAP_DISTANCE = 100;

const MM_PER_POINT = 25.4 / 72;
const LINE_HEIGHT = 1.2;
/** Text does not go into a gap beside an object that is narrower than this. */
const SMALLEST_GAP = 5;
const EPSILON = 0.001;
const WRAPPERS = new Set(["image", "rect", "chart", "barcode"]);

export const wrapMode = (element: ReportElement): WrapMode =>
  WRAPPERS.has(element.type) && (WRAP_MODES as readonly unknown[]).includes(element.props.textWrap) ? element.props.textWrap as WrapMode : "front";
const isTurned = (element: ReportElement) => typeof element.props.rotation === "number" && element.props.rotation % 360 !== 0;
/** Why the text cannot go around this object, or null. */
export const wrapObstacle = (element: ReportElement): "type" | "rotated" | null =>
  !WRAPPERS.has(element.type) ? "type" : isTurned(element) ? "rotated" : null;
const pushes = (element: ReportElement) => !["front", "behind"].includes(wrapMode(element)) && !isTurned(element) && element.props.outputHidden !== true;
const flows = (element: ReportElement) =>
  element.type === "text" && !isTurned(element) && element.props.flowText !== true && element.props.wrap !== false;

/** Top, right, bottom and left distance to the text. */
export function wrapDistance(element: ReportElement): [number, number, number, number] {
  const value = element.props.wrapDistance;
  const at = (index: number, fallback: number) => {
    const distance = Array.isArray(value) ? value[index] : undefined;
    return typeof distance === "number" && Number.isFinite(distance) ? Math.max(0, Math.min(MAX_WRAP_DISTANCE, distance)) : fallback;
  };
  return [at(0, 0), at(1, 3), at(2, 0), at(3, 3)];
}
/** Points of the outline as shares of the object's box. Without points it is the box itself. */
export function wrapPoints(element: ReportElement): [number, number][] {
  const value = element.props.wrapPoints;
  const points = Array.isArray(value) ? value.slice(0, MAX_WRAP_POINTS).filter((point): point is [number, number] =>
    Array.isArray(point) && point.length === 2 && point.every((part) => typeof part === "number" && Number.isFinite(part)))
    .map(([x, y]): [number, number] => [Math.max(0, Math.min(1, x)), Math.max(0, Math.min(1, y))]) : [];
  return points.length >= 3 ? points : [[0, 0], [1, 0], [1, 1], [0, 1]];
}

type Span = [from: number, to: number];
/** What the outline covers of a row, from left to right. */
function covered(points: [number, number][], top: number, bottom: number): Span[] {
  const levels = [top, bottom, ...points.map(([, y]) => y).filter((y) => y > top && y < bottom)].sort((a, b) => a - b);
  const spans: Span[] = [];
  const crossings = (y: number) => points.flatMap(([x1, y1], index) => {
    const [x2, y2] = points[(index + 1) % points.length]!;
    return y1 <= y !== y2 <= y ? [x1 + (y - y1) / (y2 - y1) * (x2 - x1)] : [];
  }).sort((a, b) => a - b);
  // Between two levels every edge is straight, so its two ends give the widest part.
  for (let index = 0; index < levels.length - 1; index += 1) {
    const height = levels[index + 1]! - levels[index]!;
    if (height < EPSILON) continue;
    const first = crossings(levels[index]! + height * 1e-6), last = crossings(levels[index + 1]! - height * 1e-6);
    for (let pair = 0; pair + 1 < Math.min(first.length, last.length); pair += 2)
      spans.push([Math.min(first[pair]!, last[pair]!), Math.max(first[pair + 1]!, last[pair + 1]!)]);
  }
  return spans;
}

interface Obstacle { mode: WrapMode; side: WrapSide; points: [number, number][]; left: number; right: number; top: number; bottom: number; distance: [number, number, number, number] }
function obstacle(element: ReportElement, text: ReportElement): Obstacle {
  const { x, y, width, height } = element.box, distance = wrapDistance(element);
  const left = x - text.box.x, top = y - text.box.y;
  const side = element.props.wrapSide;
  return {
    mode: wrapMode(element), distance, left: left - distance[3], right: left + width + distance[1], top: top - distance[0], bottom: top + height + distance[2],
    side: (WRAP_SIDES as readonly unknown[]).includes(side) ? side as WrapSide : "both",
    points: wrapPoints(element).map(([px, py]) => [left + px * width, top + py * height]),
  };
}
function blockedBy(item: Obstacle, top: number, bottom: number, width: number): Span[] {
  if (item.bottom <= top + EPSILON || item.top >= bottom - EPSILON) return [];
  if (item.mode === "topBottom") return [[0, width]];
  const [above, right, below, left] = item.distance;
  let spans: Span[] = [[item.left, item.right]];
  if (item.mode === "tight" || item.mode === "through") {
    // The distance above and below makes the row reach further into the outline.
    spans = covered(item.points, top - below, bottom + above).map(([from, to]) => [from - left, to + right]);
    if (!spans.length) return [];
  }
  const from = Math.min(...spans.map((span) => span[0])), to = Math.max(...spans.map((span) => span[1]));
  if (item.side === "both") return item.mode === "through" ? spans : [[from, to]];
  const onLeft = item.side === "left" || item.side === "largest" && from >= width - to;
  return onLeft ? [[from, width]] : [[0, to]];
}
function gaps(items: Obstacle[], top: number, bottom: number, width: number): Span[] {
  const blocked = items.flatMap((item) => blockedBy(item, top, bottom, width)).sort((a, b) => a[0] - b[0]);
  if (!blocked.length) return [[0, width]];
  const free: Span[] = [];
  let at = 0;
  for (const [from, to] of blocked) {
    if (from - at >= SMALLEST_GAP) free.push([at, Math.min(from, width)]);
    at = Math.max(at, to);
  }
  if (width - at >= SMALLEST_GAP) free.push([at, width]);
  return free;
}

/** One piece of a line. `left` and `width` are the room it has, `x` is where its first letter starts. */
export interface FlowLine { text: string; left: number; width: number; x: number; top: number }
export interface TextFlow { lines: FlowLine[]; lineHeight: number; /** The lines need more height than the box has. */ overflows: boolean }

const listed = (props: Record<string, unknown>) => {
  const text = String(props.text ?? "").replace(/\r\n?/g, "\n");
  return props.list === "bullet" || props.list === "number"
    ? text.split("\n").map((line, index) => `${props.list === "bullet" ? "•" : `${index + 1}.`} ${line}`).join("\n") : text;
};

function flow(text: string, element: ReportElement, items: Obstacle[], ratio: number): TextFlow {
  const { props, box } = element;
  const size = Number(props.fontSize ?? 9) > 0 ? Number(props.fontSize ?? 9) : 9, bold = Number(props.fontWeight ?? 400) >= 600;
  const spacing = typeof props.letterSpacing === "number" && Number.isFinite(props.letterSpacing) ? props.letterSpacing : 0;
  const measure = (value: string) => (helveticaWidth(value, size, bold) + spacing * value.length) * MM_PER_POINT;
  const lineHeight = size * MM_PER_POINT * ratio;
  const lines: FlowLine[] = [];
  let top = 0;
  const add = (value: string, [from, to]: Span) => {
    const space = Math.max(0, to - from - measure(value));
    lines.push({ text: value, left: from, width: to - from, top, x: from + (props.align === "right" ? space : props.align === "center" ? space / 2 : 0) });
  };
  /** The first row at or below `top` with room. Below the last object the whole width is free. */
  const row = () => {
    for (;;) {
      const free = gaps(items, top, top + lineHeight, box.width);
      if (free.length) return free;
      top = Math.max(top + EPSILON * 2, Math.min(...items.map((item) => item.bottom).filter((bottom) => bottom > top + EPSILON)));
    }
  };
  for (const paragraph of text.split("\n")) {
    const words = paragraph.match(/\s*\S+/g) ?? [];
    if (!words.length) { row(); top += lineHeight; continue; }
    let index = 0, started = false;
    while (index < words.length) {
      let used = false;
      const free = row();
      for (const span of free) {
        // Text that fits is kept as it is written, also its double spaces.
        let value = "";
        while (index < words.length) {
          const next = value + (value || !started ? words[index]! : words[index]!.trimStart());
          if (measure(next) > span[1] - span[0] + EPSILON) break;
          value = next;
          started = true;
          index += 1;
        }
        if (value) { add(value, span); used = true; }
      }
      if (!used) {
        const [from, to] = free[0]!;
        if (free.length > 1 || from > 0 || to < box.width) {
          // The word is too long for the room beside the object, so it goes below it.
          const below = items.map((item) => item.bottom).filter((bottom) => bottom > top + EPSILON);
          if (below.length) { top = Math.min(...below, top + lineHeight); continue; }
        }
        // A word that is wider than the whole box is divided. Plain text keeps it whole, as browsers do.
        const letters = [...(started ? words[index]!.trimStart() : words[index]!)];
        let count = 1;
        while (count < letters.length && (!items.length || measure(letters.slice(0, count + 1).join("")) <= to - from)) count += 1;
        add(letters.slice(0, count).join(""), [from, to]);
        started = true;
        words[index] = letters.slice(count).join("");
        if (!words[index]) index += 1;
      }
      top += lineHeight;
    }
  }
  const bottom = lines.length ? lines.at(-1)!.top + lineHeight : 0;
  return { lines, lineHeight, overflows: bottom > box.height + 0.05 };
}

/** Lines of a text that has to go around other objects of its section, or null when nothing is in its way. */
export function wrappedText(element: ReportElement, section: readonly ReportElement[]): TextFlow | null {
  if (!flows(element)) return null;
  const items = section.filter((other) => other !== element && pushes(other)).map((other) => obstacle(other, element))
    .filter((item) => item.left < element.box.width && item.right > 0 && item.top < element.box.height && item.bottom > 0);
  if (!items.length) return null;
  const ratio = Number(element.props.lineHeight);
  return flow(listed(element.props), element, items, Number.isFinite(ratio) && ratio > 0 ? ratio : LINE_HEIGHT);
}
/** Plain text for PDF, which has no line breaking of its own. */
export function brokenText(element: ReportElement, text: string): TextFlow {
  return flow(text, element, [], LINE_HEIGHT);
}

/** Texts of the document that need more height than their box has. */
export function overflowingTexts(document: ReportDocumentV1, format: "html" | "pdf"): string[] {
  return document.bands.flatMap((band) => band.elements.filter((element) => {
    const around = wrappedText(element, band.elements);
    if (around) return around.overflows;
    if (format !== "pdf" || element.type !== "text" || element.props.flowText === true || element.props.wrap === false) return false;
    const text = String(element.props.text ?? ""), broken = brokenText(element, text);
    return broken.overflows && broken.lines.length > text.split("\n").filter((line) => line.trim()).length;
  }).map((element) => element.id));
}

/** Objects behind the text are drawn first. */
export function drawOrder(elements: ReportElement[]): ReportElement[] {
  const behind = elements.filter((element) => wrapMode(element) === "behind");
  return behind.length ? [...behind, ...elements.filter((element) => !behind.includes(element))] : elements;
}
