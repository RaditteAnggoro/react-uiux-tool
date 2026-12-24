import type { ReportBand, ReportDocumentV1, ReportElement } from "../../../../src/reports/core/types";
import { isRepeatedFooter, isRepeatedHeader } from "../../../../src/reports/core/print-layout";
import { contentWidth } from "./move-objects";

const GREY = "#6B7280";
export const PAGE_NUMBER = { width: 50, height: 5 } as const;
export const PAGE_NUMBER_PROPS = { fontSize: 8, color: GREY } as const;

/** Adds a section after the last one that prints before the page footer. */
const withLastSection = (document: ReportDocumentV1, band: ReportBand): ReportDocumentV1 => {
  let at = document.bands.length;
  while (at > 0 && isRepeatedFooter(document.bands[at - 1]!)) at--;
  return { ...document, bands: [...document.bands.slice(0, at), band, ...document.bands.slice(at)] };
};
const withObjects = (document: ReportDocumentV1, bandId: string, added: ReportElement[], height = 0): ReportDocumentV1 => ({
  ...document, bands: document.bands.map((band) => band.id === bandId ? { ...band, height: Math.max(band.height, height), elements: [...band.elements, ...added] } : band),
});

/** A page number belongs in a section that prints on every page: the chosen one, else the page footer, which is made when there is none. */
export function addPageNumber(document: ReportDocumentV1, chosen: string | null, stamp: string): { document: ReportDocumentV1; bandId: string; ids: string[] } {
  const owner = document.bands.find((band) => band.id === chosen && (isRepeatedHeader(band) || isRepeatedFooter(band))) ?? document.bands.find(isRepeatedFooter);
  const band = owner ?? { id: `band-footer-${stamp}`, kind: "pageFooter" as const, height: 10, repeat: true, elements: [] };
  const page = contentWidth(document), width = Math.min(PAGE_NUMBER.width, page), y = Math.max(0, Math.min(2, band.height - PAGE_NUMBER.height));
  const places = [{ x: page - width, align: "right" }, { x: (page - width) / 2, align: "center" }, { x: 0, align: "left" }];
  const { x, align } = places.find((place) => band.elements.every(({ box }) =>
    box.x >= place.x + width || box.x + box.width <= place.x || box.y >= y + PAGE_NUMBER.height || box.y + box.height <= y)) ?? places[0]!;
  const id = `el-page-number-${stamp}`;
  const next = owner ? document : { ...document, bands: [...document.bands, band] };
  return { bandId: band.id, ids: [id], document: withObjects(next, band.id, [{ id, type: "pageNumber", box: { x, y, width, height: PAGE_NUMBER.height }, props: { ...PAGE_NUMBER_PROPS, align } }]) };
}

const ROLES = {
  en: { roles: ["Prepared by", "Checked by", "Approved by", "Received by"], name: "( Name )", date: "Date:", section: "Signatures" },
  id: { roles: ["Dibuat oleh", "Diperiksa oleh", "Disetujui oleh", "Diterima oleh"], name: "( Nama )", date: "Tanggal:", section: "Tanda tangan" },
};
/** Two signatures are for who makes and who approves. */
const SIGNERS: Record<number, number[]> = { 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] };
const SIGNATURE_HEIGHT = 36;

/**
 * Columns to sign in: who, room for the signature, a rule, the name and the date. The words follow the language of the report.
 * They are ordinary objects in one group. Without a place they get a section of their own at the end, which never splits over two pages.
 * A section grows no higher than fits on a page, so a block that is dropped low moves up. Null means that the page has no room for it.
 */
export function addSignatures(document: ReportDocumentV1, count: 2 | 3 | 4, stamp: string, place?: { bandId: string; y: number }): { document: ReportDocumentV1; bandId: string; ids: string[] } | null {
  const { height, margins } = document.page, owner = document.bands.find((band) => band.id === place?.bandId);
  const repeated = document.bands.filter((band) => band !== owner && (isRepeatedHeader(band) || isRepeatedFooter(band)));
  const room = Math.max(owner?.height ?? 0, repeated.reduce((left, band) => left - band.height, height - margins.top - margins.bottom)) - SIGNATURE_HEIGHT;
  if (room < 0) return null;
  const words = ROLES[/^id\b/i.test(document.locale) ? "id" : "en"], page = contentWidth(document);
  const gap = Math.min(10, page * 0.05), width = (page - gap * (count - 1)) / count, top = Math.min(place?.y ?? 4, room), groupId = `group-signature-${stamp}`;
  const elements = SIGNERS[count]!.flatMap((role, column): ReportElement[] => {
    const part = (name: string, type: ReportElement["type"], y: number, height: number, props: ReportElement["props"]): ReportElement =>
      ({ id: `el-sign-${name}-${column + 1}-${stamp}`, type, groupId, box: { x: Math.round(column * (width + gap) * 100) / 100, y: top + y, width: Math.floor(width * 100) / 100, height }, props });
    const text = (name: string, y: number, value: string, look: ReportElement["props"]) => part(name, "text", y, 5, { text: value, align: "center", ...look });
    return [
      text("role", 0, words.roles[role]!, { fontSize: 9 }),
      part("rule", "line", 24, 0.3, { color: "#374151" }),
      text("name", 25.5, words.name, { fontSize: 9, fontWeight: 600 }),
      text("date", 30.5, words.date, { fontSize: 8, color: GREY }),
    ];
  });
  const ids = elements.map((element) => element.id);
  if (place) return { bandId: place.bandId, ids, document: withObjects(document, place.bandId, elements, top + SIGNATURE_HEIGHT) };
  const band: ReportBand = { id: `band-signature-${stamp}`, kind: "summary", label: words.section, height: top + SIGNATURE_HEIGHT, elements };
  return { bandId: band.id, ids, document: withLastSection(document, band) };
}
