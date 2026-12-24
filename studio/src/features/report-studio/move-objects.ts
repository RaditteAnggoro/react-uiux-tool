// Copyright (c) 2026 RA. MIT License.
import type { ReportBand, ReportDocumentV1, ReportElement } from "../../../../src/reports/core/types";
import { clampOffset, groupOffsetRange } from "../../canvas/geometry";

const COPY_OFFSET_MM = 4;

/** Objects are positioned from the left margin, so only the printable width is available to them. */
export const contentWidth = ({ page }: ReportDocumentV1) => page.width - page.margins.left - page.margins.right;

export const canHold = (band: ReportBand, elements: ReportElement[]) => {
  const ids = new Set(elements.map((element) => element.id));
  const top = Math.min(...elements.map((element) => element.box.y));
  const bottom = Math.max(...elements.map((element) => element.box.y + element.box.height));
  const tables = [...elements, ...band.elements.filter((element) => !ids.has(element.id))].filter((element) => element.type === "table");
  return bottom - top <= band.height && tables.length <= 1;
};

const shifted = (element: ReportElement, dx: number, dy: number): ReportElement =>
  dx || dy ? { ...element, box: { ...element.box, x: element.box.x + dx, y: element.box.y + dy } } : element;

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
  if (!canHold(band, elements)) return { document, refused: true };
  const range = groupOffsetRange(elements.map((element) => element.box), { width: contentWidth(document), height: band.height });
  const top = Math.min(...elements.map((element) => element.box.y)), bottom = Math.max(...elements.map((element) => element.box.y + element.box.height));
  // The objects enter a new section, so they must end up inside it.
  const y = Math.min(band.height - bottom, Math.max(-top, dy + target.offsetY));
  const moved = elements.map((element) => shifted(element, clampOffset(dx, range.x), y));
  return { refused: false, bandId: band.id, document: { ...document, bands: document.bands.map((item) =>
    item === owners[0] ? { ...item, elements: item.elements.filter((element) => !ids.includes(element.id)) }
      : item === band ? { ...item, elements: [...item.elements, ...moved] } : item) } };
}

/** Copies a selection inside its own sections. Copied groups become new groups. */
export function copyObjects(document: ReportDocumentV1, ids: string[], stamp: string): { document: ReportDocumentV1; ids: string[] } {
  const originals = document.bands.flatMap((band) => band.elements).filter((element) => ids.includes(element.id));
  const suffix = `-copy-${stamp}`;
  const copyId = new Map(originals.map((element, index) =>
    [element.id, `${element.id.replace(/-copy-[a-z0-9]+(?:-\d+)?$/, "").slice(0, 64 - suffix.length - 4)}${suffix}-${index}`]));
  const groups = [...new Set(originals.map((element) => element.groupId).filter((id): id is string => !!id))];
  const groupId = (element: ReportElement) => element.groupId && originals.filter((item) => item.groupId === element.groupId).length > 1
    ? `group${suffix}-${groups.indexOf(element.groupId)}` : undefined;
  const bands = document.bands.map((band) => {
    const chosen = band.elements.filter((element) => copyId.has(element.id));
    if (!chosen.length) return band;
    const range = groupOffsetRange(chosen.map((element) => element.box), { width: contentWidth(document), height: band.height });
    const copies = chosen.map((element) => {
      const { groupId: _original, ...rest } = shifted(element, clampOffset(COPY_OFFSET_MM, range.x), clampOffset(COPY_OFFSET_MM, range.y));
      const group = groupId(element);
      return { ...rest, id: copyId.get(element.id)!, props: { ...element.props }, ...(group ? { groupId: group } : {}) };
    });
    return { ...band, elements: [...band.elements, ...copies] };
  });
  return { document: { ...document, bands }, ids: originals.map((element) => copyId.get(element.id)!) };
}
