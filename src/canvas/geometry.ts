// Copyright (c) 2026 RA. MIT License.
/**
 * Canvas rules shared by the three editors. Every function here is pure. The React canvas runs
 * in a separate frame, so `canvasRulesSource` hands it the same functions as source text.
 */
export interface Box { x: number; y: number; width: number; height: number }
export interface OffsetRange { min: number; max: number }
export type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
export type AlignMode = "left" | "right" | "centerH" | "top" | "bottom" | "middleV";
/** A line at `at`, drawn from `from` to `to`. Axis "x" is a vertical line. `gap` is the empty distance it spans. */
export interface Guide { axis: "x" | "y"; at: number; from: number; to: number; gap: number | null; gapAt: number }

export const HANDLES: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
/** A press becomes a drag only after this distance on screen. */
export const DRAG_START_PX = 4;
/** How close an edge has to be on screen before it snaps. */
export const SNAP_PX = 5;

export function clampOffset(value: number, range: OffsetRange): number {
  return Math.min(range.max, Math.max(range.min, value));
}

/**
 * How far a whole selection can move inside an area. One range for all objects keeps their
 * spacing. An object that already sits outside is not pulled in, only kept from going further.
 */
export function groupOffsetRange(boxes: Box[], area: { width: number; height: number }): { x: OffsetRange; y: OffsetRange } {
  const frame = unionBox(boxes);
  return {
    x: { min: Math.min(0, -frame.x) + 0, max: Math.max(0, area.width - frame.x - frame.width) },
    y: { min: Math.min(0, -frame.y) + 0, max: Math.max(0, area.height - frame.y - frame.height) },
  };
}

/** The smallest box around all boxes. */
export function unionBox(boxes: Box[]): Box {
  const x = Math.min(...boxes.map((box) => box.x)), y = Math.min(...boxes.map((box) => box.y));
  return {
    x, y,
    width: Math.max(...boxes.map((box) => box.x + box.width)) - x,
    height: Math.max(...boxes.map((box) => box.y + box.height)) - y,
  };
}

/** Moves the edges that belong to a handle. The opposite edges stay where they are. */
export function resizeFrame(
  frame: Box, handle: Handle, dx: number, dy: number,
  limits: { minWidth: number; minHeight: number; left?: number; top?: number; right?: number; bottom?: number },
): Box {
  let left = frame.x, top = frame.y, right = frame.x + frame.width, bottom = frame.y + frame.height;
  // An edge that already sits outside its limit may stay there, but does not go further.
  if (handle.includes("e")) right = Math.max(left + limits.minWidth, Math.min(right + dx, Math.max(right, limits.right ?? Infinity)));
  if (handle.includes("w")) left = Math.min(right - limits.minWidth, Math.max(left + dx, Math.min(left, limits.left ?? -Infinity)));
  if (handle.includes("s")) bottom = Math.max(top + limits.minHeight, Math.min(bottom + dy, Math.max(bottom, limits.bottom ?? Infinity)));
  if (handle.includes("n")) top = Math.min(bottom - limits.minHeight, Math.max(top + dy, Math.min(top, limits.top ?? -Infinity)));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** How small a shared frame may become before one of its objects is smaller than `minimum`. */
export function smallestFrame(boxes: Box[], frame: Box, minimum: number): { minWidth: number; minHeight: number } {
  const scale = (sizes: number[]) => Math.max(0, ...sizes.filter((size) => size > 0).map((size) => Math.min(1, minimum / size)));
  return {
    minWidth: frame.width * scale(boxes.map((box) => box.width)),
    minHeight: frame.height * scale(boxes.map((box) => box.height)),
  };
}

/** Puts a box at the same relative place and size in another frame. */
export function scaleInto(box: Box, from: Box, to: Box): Box {
  const x = from.width ? to.width / from.width : 1, y = from.height ? to.height / from.height : 1;
  return { x: to.x + (box.x - from.x) * x, y: to.y + (box.y - from.y) * y, width: box.width * x, height: box.height * y };
}

/** Aligns boxes with a frame: the selection itself, its section, or the page. */
export function alignBoxes(boxes: Box[], mode: AlignMode, frame: Box = unionBox(boxes)): Box[] {
  return boxes.map((box) => {
    if (mode === "left") return { ...box, x: frame.x };
    if (mode === "right") return { ...box, x: frame.x + frame.width - box.width };
    if (mode === "centerH") return { ...box, x: frame.x + (frame.width - box.width) / 2 };
    if (mode === "top") return { ...box, y: frame.y };
    if (mode === "bottom") return { ...box, y: frame.y + frame.height - box.height };
    return { ...box, y: frame.y + (frame.height - box.height) / 2 };
  });
}

/** Gives every pair of neighbours the same gap. The outer edges of the frame stay where they are. */
export function distributeBoxes(boxes: Box[], axis: "x" | "y", frame: Box = unionBox(boxes)): Box[] {
  const size = axis === "x" ? "width" : "height";
  const order = boxes.map((_, index) => index).sort((a, b) =>
    boxes[a]![axis] + boxes[a]![size] / 2 - (boxes[b]![axis] + boxes[b]![size] / 2) || a - b);
  const gap = (frame[size] - boxes.reduce((sum, box) => sum + box[size], 0)) / Math.max(1, boxes.length - 1);
  const result = [...boxes];
  let at = frame[axis];
  for (const index of order) {
    result[index] = { ...boxes[index]!, [axis]: at };
    at += boxes[index]![size] + gap;
  }
  return result;
}

/** The distance from moving edges to the nearest target edge, or from a moving centre to the nearest centre. */
export function nearestLine(edges: number[], centre: number | null, targets: Box[], axis: "x" | "y", threshold: number): number | null {
  const size = axis === "x" ? "width" : "height";
  let best: number | null = null;
  const consider = (distance: number) => {
    if (Math.abs(distance) <= threshold && (best === null || Math.abs(distance) < Math.abs(best))) best = distance;
  };
  for (const target of targets) {
    for (const edge of edges) for (const line of [target[axis], target[axis] + target[size]]) consider(line - edge);
    if (centre !== null) consider(target[axis] + target[size] / 2 - centre);
  }
  return best;
}

/** Lines through every target edge or centre that a box touches, with the distance to the nearest one. */
export function guidesFor(box: Box, targets: Box[], axes: Array<"x" | "y">): Guide[] {
  const guides: Guide[] = [];
  for (const axis of axes) {
    const size = axis === "x" ? "width" : "height", other = axis === "x" ? "y" : "x", otherSize = axis === "x" ? "height" : "width";
    for (const [at, share] of [[box[axis], null], [box[axis] + box[size] / 2, 0.5], [box[axis] + box[size], null]] as const) {
      const touched = targets.filter((target) => (share === null ? [0, 1] : [share]).some((part) => Math.abs(target[axis] + target[size] * part - at) < 0.01));
      if (!touched.length || guides.some((guide) => guide.axis === axis && Math.abs(guide.at - at) < 0.01)) continue;
      const start = box[other], end = box[other] + box[otherSize];
      let gap: number | null = null, gapAt = (start + end) / 2;
      for (const target of touched) {
        const before = start - (target[other] + target[otherSize]), after = target[other] - end;
        const distance = Math.max(before, after);
        if (distance <= 0 || gap !== null && distance >= gap) continue;
        gap = distance;
        gapAt = before > after ? start - before / 2 : end + after / 2;
      }
      guides.push({
        axis, at, gap, gapAt,
        from: Math.min(start, ...touched.map((target) => target[other])),
        to: Math.max(end, ...touched.map((target) => target[other] + target[otherSize])),
      });
    }
  }
  return guides;
}

/** Moves a frame so that an edge or its centre lines up with a target that is close enough. */
export function snapMove(
  frame: Box, dx: number, dy: number, targets: Box[], threshold: number, axes: Array<"x" | "y"> = ["x", "y"],
): { dx: number; dy: number; snapped: Array<"x" | "y"> } {
  const x = axes.includes("x") ? nearestLine([frame.x + dx, frame.x + dx + frame.width], frame.x + dx + frame.width / 2, targets, "x", threshold) : null;
  const y = axes.includes("y") ? nearestLine([frame.y + dy, frame.y + dy + frame.height], frame.y + dy + frame.height / 2, targets, "y", threshold) : null;
  const snapped: Array<"x" | "y"> = [];
  if (x !== null) snapped.push("x");
  if (y !== null) snapped.push("y");
  return { dx: dx + (x ?? 0), dy: dy + (y ?? 0), snapped };
}

/** The same for the edges that a resize handle moves. */
export function snapResize(
  frame: Box, handle: Handle, dx: number, dy: number, targets: Box[], threshold: number,
): { dx: number; dy: number; snapped: Array<"x" | "y"> } {
  const horizontal = handle.includes("e") ? frame.x + frame.width : handle.includes("w") ? frame.x : null;
  const vertical = handle.includes("s") ? frame.y + frame.height : handle.includes("n") ? frame.y : null;
  const x = horizontal === null ? null : nearestLine([horizontal + dx], null, targets, "x", threshold);
  const y = vertical === null ? null : nearestLine([vertical + dy], null, targets, "y", threshold);
  const snapped: Array<"x" | "y"> = [];
  if (x !== null) snapped.push("x");
  if (y !== null) snapped.push("y");
  return { dx: dx + (x ?? 0), dy: dy + (y ?? 0), snapped };
}

/** Shift keeps a drag on the axis that moved furthest. */
export function lockAxis(dx: number, dy: number, locked: boolean): { dx: number; dy: number } {
  if (!locked) return { dx, dy };
  return Math.abs(dx) >= Math.abs(dy) ? { dx, dy: 0 } : { dx: 0, dy };
}

/** The rules as script text. `__name` is added by some TypeScript runners and has no effect. */
export function canvasRulesSource(): string {
  const rules = [unionBox, resizeFrame, smallestFrame, scaleInto, alignBoxes, distributeBoxes, nearestLine, guidesFor, snapMove, snapResize, lockAxis];
  return `const __name=(value)=>value;\n${rules.map((rule) => rule.toString()).join("\n")}`;
}
