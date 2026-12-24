import type { ReportBand, ReportDocumentV1, ReportElement } from "./types.js";

/** Page headers and footers repeat on every page unless explicitly turned off. */
export function isRepeatedHeader(band: ReportBand): boolean {
  return band.kind === "pageHeader" && band.repeat !== false;
}

export function isRepeatedFooter(band: ReportBand): boolean {
  return band.kind === "pageFooter" && band.repeat !== false;
}

/** Sections in the order they print. The document keeps its own stored order. */
export function bandsInPrintOrder(bands: readonly ReportBand[]): ReportBand[] {
  return [
    ...bands.filter(isRepeatedHeader),
    ...bands.filter((band) => !isRepeatedHeader(band) && !isRepeatedFooter(band)),
    ...bands.filter(isRepeatedFooter),
  ];
}

/** An explicit format wins; otherwise the wording follows the report locale. */
export function pageNumberText(
  document: Pick<ReportDocumentV1, "locale">,
  element: ReportElement,
  page: number | string,
  total: number | string,
): string {
  const fallback = /^id\b/i.test(document.locale) ? "Halaman {page} dari {total}" : "Page {page} of {total}";
  return String(element.props.format ?? fallback)
    .replace("{page}", String(page))
    .replace("{total}", String(total));
}
