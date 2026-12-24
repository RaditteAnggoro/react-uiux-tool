// Copyright (c) 2026 RA. MIT License.
import type { AlignTo, ArrangeAction } from "../../ui/arrange";
import type { ReportBand, ReportDocumentV1, ReportElement } from "../../../../src/reports/core/types";
import { alignBoxes, clampOffset, distributeBoxes, groupOffsetRange, scaleInto, type AlignMode, type Box } from "../../canvas/geometry";
import { bandsInPrintOrder } from "../../../../src/reports/core/print-layout";

export const COPY_OFFSET_MM = 4;
/** What a selection is aligned with. */
const tidy = (value: number) => Math.round(value * 1000) / 1000;
const tidyBox = (box: Box): Box => ({ x: tidy(box.x), y: tidy(box.y), width: tidy(box.width), height: tidy(box.height) });

/** Objects are positioned from the left margin, so only the printable width is available to them. */
export const contentWidth = ({ page }: ReportDocumentV1) => page.width - page.margins.left - page.margins.right;

/** The place of a new picture: its own size, or as large as the section and the page allow, with its proportions. */
export function pictureBox(size: { width: number; height: number }, at: { x: number; y: number }, room: { width: number; height: number }): Box {
  const scale = Math.min(1, room.width / size.width, room.height / size.height);
  const width = size.width * scale, height = size.height * scale;
  return tidyBox({ x: Math.max(0, Math.min(at.x, room.width - width)), y: Math.max(0, Math.min(at.y, room.height - height)), width, height });
}

/** The place of a new picture that does not start where another object starts. It steps away from `at`, and back when the section ends there. */
export function freePictureBox(size: { width: number; height: number }, at: { x: number; y: number }, room: { width: number; height: number }, taken: Array<{ x: number; y: number }>): Box {
  const steps = Math.ceil(Math.max(room.width, room.height) / COPY_OFFSET_MM);
  for (const way of [1, -1]) for (let step = 0; step <= steps; step++) {
    const away = way * step * COPY_OFFSET_MM, box = pictureBox(size, { x: at.x + away, y: at.y + away }, room);
    if (!taken.some((other) => other.x === box.x && other.y === box.y)) return box;
  }
  return pictureBox(size, at, room);
}

/** Whether a section has room for these objects. Copies come on top of the objects they were made from. */
export const canHold = (band: ReportBand, elements: ReportElement[], copies = false) => {
  const ids = new Set(copies ? [] : elements.map((element) => element.id));
  const top = Math.min(...elements.map((element) => element.box.y));
  const bottom = Math.max(...elements.map((element) => element.box.y + element.box.height));
  const tables = [...elements, ...band.elements.filter((element) => !ids.has(element.id))].filter((element) => element.type === "table");
  return bottom - top <= band.height && tables.length <= 1;
};

const shifted = (element: ReportElement, dx: number, dy: number): ReportElement =>
  dx || dy ? { ...element, box: { ...element.box, x: element.box.x + dx, y: element.box.y + dy } } : element;

/** Whether a section has room for these objects and for the ones that follow their texts into it. */
export const canReceive = (document: ReportDocumentV1, band: ReportBand, elements: ReportElement[]) => {
  const ids = new Set(elements.map((element) => element.id)), texts = new Set(elements.filter((element) => element.type === "text").map((element) => element.id));
  // A follower finds its own place in the section, so only its height matters.
  return canHold(band, elements) && document.bands.every((owner) => owner === band || owner.elements.every((element) =>
    ids.has(element.id) || !texts.has(String(element.props.wrapAnchor)) || element.props.layoutLocked === true || element.box.height <= band.height));
};

/** Moves a selection by one offset. `freeY` lets it leave its section while a drag is still going on. */
export function offsetObjects(document: ReportDocumentV1, ids: string[], dx: number, dy: number, freeY = false): ReportDocumentV1 {
  const chosen = document.bands.map((band) => band.elements.filter((element) => ids.includes(element.id)));
  const ranges = document.bands.flatMap((band, index) => chosen[index]!.length
    ? [groupOffsetRange(chosen[index]!.map((element) => element.box), { width: contentWidth(document), height: band.height })] : []);
  if (!ranges.length) return document;
  const x = ranges.reduce((value, range) => clampOffset(value, range.x), dx);
  const y = freeY ? dy : ranges.reduce((value, range) => clampOffset(value, range.y), dy);
  if (!x && !y) return document;
  return { ...document, bands: document.bands.map((band, index) => chosen[index]!.length
    ? { ...band, elements: band.elements.map((element) => ids.includes(element.id) ? shifted(element, x, y) : element) } : band) };
}

/**
 * Moves the objects that belong to a text (`props.wrapAnchor`) along with it, also to another section.
 * Resizing a text leaves them where they are.
 */
export function followTexts(before: ReportDocumentV1, after: ReportDocumentV1): ReportDocumentV1 {
  if (before === after || !after.bands.some((band) => band.elements.some((element) => typeof element.props.wrapAnchor === "string"))) return after;
  const old = new Map(before.bands.flatMap((band) => band.elements.map((element) => [element.id, { element, bandId: band.id }] as const)));
  const moved = new Map<string, { bandId: string; dx: number; dy: number }>();
  for (const band of after.bands) for (const element of band.elements) {
    const from = old.get(element.id);
    if (!from || element.type !== "text" || from.element.box.width !== element.box.width || from.element.box.height !== element.box.height) continue;
    const dx = element.box.x - from.element.box.x, dy = element.box.y - from.element.box.y;
    if (dx || dy || from.bandId !== band.id) moved.set(element.id, { bandId: band.id, dx, dy });
  }
  if (!moved.size) return after;
  const arriving = new Map<string, ReportElement[]>();
  const bands = after.bands.map((band) => ({ ...band, elements: band.elements.filter((element) => {
    const step = moved.get(String(element.props.wrapAnchor)), from = old.get(element.id);
    // An object that was selected as well has already moved.
    if (!step || !from || element.props.layoutLocked === true || from.bandId !== band.id || JSON.stringify(from.element.box) !== JSON.stringify(element.box)) return true;
    const target = after.bands.find((item) => item.id === step.bandId)!;
    const range = groupOffsetRange([element.box], { width: contentWidth(after), height: target.height });
    const next = shifted(element, clampOffset(step.dx, range.x), clampOffset(step.dy, range.y));
    arriving.set(step.bandId, [...arriving.get(step.bandId) ?? [], { ...next, id: element.id }]);
    return false;
  }) }));
  // Objects that stay in their section keep their place in the drawing order.
  return { ...after, bands: bands.map((band, index) => {
    const incoming = new Map((arriving.get(band.id) ?? []).map((element) => [element.id, element]));
    const own = after.bands[index]!.elements.flatMap((element) => {
      const next = incoming.get(element.id);
      incoming.delete(element.id);
      return next ? [next] : band.elements.includes(element) ? [element] : [];
    });
    return { ...band, elements: [...own, ...incoming.values()] };
  }) };
}

/**
 * Finishes a drag. The section under the pointer becomes the owner, because a report object
 * prints with the section that holds it. `offsetY` is how far that section starts from the original one.
 */
export function dropObjects(
  document: ReportDocumentV1, ids: string[], dx: number, dy: number, target?: { bandId: string; offsetY: number },
): { document: ReportDocumentV1; refused: boolean; bandId?: string } {
  const owners = document.bands.filter((band) => band.elements.some((element) => ids.includes(element.id)));
  const band = document.bands.find((item) => item.id === target?.bandId);
  if (!band || !target || owners.length !== 1 || owners[0] === band) return { document: offsetObjects(document, ids, dx, dy), refused: false };
  const elements = owners[0]!.elements.filter((element) => ids.includes(element.id));
  if (!canReceive(document, band, elements)) return { document, refused: true };
  const range = groupOffsetRange(elements.map((element) => element.box), { width: contentWidth(document), height: band.height });
  const top = Math.min(...elements.map((element) => element.box.y)), bottom = Math.max(...elements.map((element) => element.box.y + element.box.height));
  // The objects enter a new section, so they must end up inside it.
  const y = Math.min(band.height - bottom, Math.max(-top, dy + target.offsetY));
  const moved = elements.map((element) => shifted(element, clampOffset(dx, range.x), y));
  return { refused: false, bandId: band.id, document: { ...document, bands: document.bands.map((item) =>
    item === owners[0] ? { ...item, elements: item.elements.filter((element) => !ids.includes(element.id)) }
      : item === band ? { ...item, elements: [...item.elements, ...moved] } : item) } };
}

/**
 * The objects of a selection that may move. A locked object stays behind. A whole group with a
 * locked member stays as well, because moving the others would change the spacing inside it.
 */
export function movableIds(document: ReportDocumentV1, ids: string[]): string[] {
  const elements = document.bands.flatMap((band) => band.elements), chosen = new Set(ids);
  const fixedGroups = new Set(elements.filter((element) => element.groupId && element.props.layoutLocked === true).map((element) => element.groupId!)
    .filter((group) => elements.every((element) => element.groupId !== group || chosen.has(element.id))));
  return elements.filter((element) => chosen.has(element.id) && element.props.layoutLocked !== true && !(element.groupId && fixedGroups.has(element.groupId)))
    .map((element) => element.id);
}

/** Where each section starts on the canvas, in millimetres from the top margin. */
export function sectionTops(document: ReportDocumentV1): Map<string, number> {
  let top = 0;
  return new Map(bandsInPrintOrder(document.bands).map((band) => { const at = top; top += band.height; return [band.id, at] as const; }));
}

/** Everything a moving selection can line up with, measured from the section `origin`. */
export function snapTargets(document: ReportDocumentV1, moving: string[], origin: string): Box[] {
  const tops = sectionTops(document), base = tops.get(origin) ?? 0, { page } = document;
  return [
    { x: -page.margins.left, y: -page.margins.top - base, width: page.width, height: page.height },
    ...document.bands.flatMap((band) => {
      const y = (tops.get(band.id) ?? 0) - base;
      return [{ x: 0, y, width: contentWidth(document), height: band.height },
        ...band.elements.filter((element) => !moving.includes(element.id)).map((element) => ({ ...element.box, y: element.box.y + y }))];
    }),
  ];
}

/** The boxes of a selection, measured from the section `origin`. */
export function boxesFrom(document: ReportDocumentV1, ids: string[], origin: string): Box[] {
  const tops = sectionTops(document), base = tops.get(origin) ?? 0;
  return document.bands.flatMap((band) => band.elements.filter((element) => ids.includes(element.id))
    .map((element) => ({ ...element.box, y: element.box.y + (tops.get(band.id) ?? 0) - base })));
}

const withBoxes = (document: ReportDocumentV1, boxes: Map<string, Box>): ReportDocumentV1 => {
  let changed = false;
  const bands = document.bands.map((band) => ({ ...band, elements: band.elements.map((element) => {
    const box = boxes.get(element.id);
    if (!box || (box.x === element.box.x && box.y === element.box.y && box.width === element.box.width && box.height === element.box.height)) return element;
    changed = true;
    return { ...element, box };
  }) }));
  return changed ? { ...document, bands } : document;
};

/** Resizes a selection with one shared frame. */
export function resizeObjects(document: ReportDocumentV1, ids: string[], from: Box, to: Box): ReportDocumentV1 {
  return withBoxes(document, new Map(document.bands.flatMap((band) => band.elements).filter((element) => ids.includes(element.id))
    .map((element) => [element.id, ids.length === 1 ? tidyBox(to) : tidyBox(scaleInto(element.box, from, to))])));
}


/** Aligns or distributes a selection. Each section arranges its own objects when the section is the reference. */
export function arrangeObjects(document: ReportDocumentV1, ids: string[], action: ArrangeAction, to: AlignTo): ReportDocumentV1 {
  const movable = new Set(movableIds(document, ids)), width = contentWidth(document), { page } = document;
  const boxes = new Map<string, Box>();
  const arrange = (elements: ReportElement[], frame?: Box, height = Infinity) => {
    const own = elements.map((element) => element.box);
    const placed = "align" in action ? alignBoxes(own, action.align, frame) : distributeBoxes(own, action.distribute, frame);
    elements.forEach((element, index) => {
      if (!movable.has(element.id)) return;
      const box = placed[index]!;
      boxes.set(element.id, tidyBox({ ...box,
        x: Math.max(0, frame ? Math.min(box.x, Math.max(0, width - box.width)) : box.x),
        y: Math.max(0, frame ? Math.min(box.y, Math.max(0, height - box.height)) : box.y) }));
    });
  };
  const chosen = (band: ReportBand) => band.elements.filter((element) => ids.includes(element.id));
  if (to === "page") {
    // Sections flow over the page, so only the horizontal position is known here.
    const all = document.bands.flatMap(chosen);
    if (all.length) arrange(all, { x: -page.margins.left, y: 0, width: page.width, height: 0 });
  } else if (to === "selection" && ("align" in action ? ["left", "centerH", "right"].includes(action.align) : action.distribute === "x")) {
    // Every section shares the same horizontal position.
    arrange(document.bands.flatMap(chosen));
  } else for (const band of document.bands) {
    const elements = chosen(band);
    if (elements.length) arrange(elements, to === "section" ? { x: 0, y: 0, width, height: band.height } : undefined, band.height);
  }
  return withBoxes(document, boxes);
}

/** Puts a selection in front of or behind everything else in its sections, in its present order. */
export function orderObjects(document: ReportDocumentV1, ids: string[], front: boolean): ReportDocumentV1 {
  let changed = false;
  const bands = document.bands.map((band) => {
    const chosen = band.elements.filter((element) => ids.includes(element.id));
    if (!chosen.length) return band;
    const rest = band.elements.filter((element) => !ids.includes(element.id));
    const elements = front ? [...rest, ...chosen] : [...chosen, ...rest];
    if (elements.every((element, index) => element === band.elements[index])) return band;
    changed = true;
    return { ...band, elements };
  });
  return changed ? { ...document, bands } : document;
}

export interface CopiedObject { bandId: string; element: ReportElement }
export const copiedObjects = (document: ReportDocumentV1, ids: string[]): CopiedObject[] =>
  document.bands.flatMap((band) => band.elements.filter((element) => ids.includes(element.id)).map((element) => ({ bandId: band.id, element: structuredClone(element) })));

/** Pastes copied objects into one section, or into their own sections when `bandId` is missing. */
export function pasteObjects(
  document: ReportDocumentV1, copied: CopiedObject[], stamp: string, bandId?: string, offset = COPY_OFFSET_MM,
): { document: ReportDocumentV1; ids: string[]; refused: boolean } {
  const fallback = bandId ?? document.bands[0]?.id;
  const landing = copied.map(({ bandId: own, element }) => ({ element, bandId: bandId ?? (document.bands.some((band) => band.id === own) ? own : fallback) }));
  const none = { document, ids: [], refused: landing.length > 0 };
  if (!fallback || !landing.length) return none;
  const originals = landing.map(({ element }) => element);
  const copyId = copyNames(originals, stamp);
  const groupId = copyGroups(originals, stamp);
  let refused = false;
  const bands = document.bands.map((band) => {
    const chosen = landing.filter((item) => item.bandId === band.id).map((item) => item.element);
    if (!chosen.length) return band;
    if (!canHold(band, chosen, true)) { refused = true; return band; }
    const range = groupOffsetRange(chosen.map((element) => element.box), { width: contentWidth(document), height: band.height });
    const bottom = Math.max(...chosen.map((element) => element.box.y + element.box.height));
    // Objects from a taller section are pulled up until they fit.
    const y = Math.min(clampOffset(offset, range.y), band.height - bottom);
    return { ...band, elements: [...band.elements, ...chosen.map((element) => copyOf(element, clampOffset(offset, range.x), y, copyId, groupId))] };
  });
  return refused ? none : { document: { ...document, bands }, ids: originals.map((element) => copyId.get(element.id)!), refused: false };
}

const copyNames = (originals: ReportElement[], stamp: string) => {
  const suffix = `-copy-${stamp}`;
  return new Map(originals.map((element, index) =>
    [element.id, `${element.id.replace(/-copy-[a-z0-9]+(?:-\d+)?$/, "").slice(0, 64 - suffix.length - 4)}${suffix}-${index}`]));
};
const copyGroups = (originals: ReportElement[], stamp: string) => {
  const groups = [...new Set(originals.map((element) => element.groupId).filter((id): id is string => !!id))];
  return (element: ReportElement) => element.groupId && originals.filter((item) => item.groupId === element.groupId).length > 1
    ? `group-copy-${stamp}-${groups.indexOf(element.groupId)}` : undefined;
};
const copyOf = (element: ReportElement, dx: number, dy: number, names: Map<string, string>, groupId: (element: ReportElement) => string | undefined) => {
  const { groupId: _original, ...rest } = shifted(element, dx, dy);
  const group = groupId(element);
  // A copy belongs to the copied text, or to no text.
  const { wrapAnchor, ...props } = element.props, anchor = names.get(String(wrapAnchor));
  return { ...rest, id: names.get(element.id)!, props: { ...props, ...(anchor ? { wrapAnchor: anchor } : {}) }, ...(group ? { groupId: group } : {}) };
};

/** Copies a selection inside its own sections. Copied groups become new groups. */
export function copyObjects(document: ReportDocumentV1, ids: string[], stamp: string): { document: ReportDocumentV1; ids: string[]; refused: boolean } {
  const originals = document.bands.flatMap((band) => band.elements).filter((element) => ids.includes(element.id));
  // A section prints one table, so a second one would show the rows of the first.
  if (originals.some((element) => element.type === "table")) return { document, ids, refused: true };
  const copyId = copyNames(originals, stamp), groupId = copyGroups(originals, stamp);
  const bands = document.bands.map((band) => {
    const chosen = band.elements.filter((element) => copyId.has(element.id));
    if (!chosen.length) return band;
    const range = groupOffsetRange(chosen.map((element) => element.box), { width: contentWidth(document), height: band.height });
    const dx = clampOffset(COPY_OFFSET_MM, range.x), dy = clampOffset(COPY_OFFSET_MM, range.y);
    const copies = chosen.map((element) => copyOf(element, dx, dy, copyId, groupId));
    return { ...band, elements: [...band.elements, ...copies] };
  });
  return { document: { ...document, bands }, ids: originals.map((element) => copyId.get(element.id)!), refused: false };
}
