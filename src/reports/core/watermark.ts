import { helveticaWidth } from "../formats/pdf-font.js";
import type { ReportDocumentV1 } from "./types.js";

export const MAX_WATERMARK = 40;
export const WATERMARK_DIRECTIONS = ["diagonal", "horizontal"] as const;
export const WATERMARK_COLOR = "#DDE1E7";
const MM_PER_POINT = 25.4 / 72;
/** Larger letters than this say no more, and hide more of a page with a short word. */
const MAX_POINTS = 120;
/** Capitals of Helvetica and Arial, as a share of the font size. */
const CAPITALS = 0.718;

export interface WatermarkLayout {
  text: string;
  color: string;
  /** Font size in points that fits the page. */
  size: number;
  /** Width of the text in mm. */
  width: number;
  /** Clockwise, as in CSS. */
  degrees: number;
}

/** The words behind every page, such as DRAFT or COPY, in the middle and as large as the page allows. */
export function watermarkLayout({ watermark, page }: Pick<ReportDocumentV1, "watermark" | "page">): WatermarkLayout | null {
  const text = watermark?.text.trim();
  if (!watermark || !text) return null;
  const diagonal = watermark.direction !== "horizontal";
  const unit = helveticaWidth(text, 1, true) * MM_PER_POINT;
  // At 45° a text needs (width + height) / √2 of the page in both directions.
  const room = diagonal ? Math.min(page.width, page.height) * 0.9 * Math.SQRT2 / (unit + CAPITALS * MM_PER_POINT)
    : Math.min(page.width * 0.85 / unit, page.height * 0.85 / (CAPITALS * MM_PER_POINT));
  const size = Math.floor(Math.min(MAX_POINTS, room) * 10) / 10;
  return { text, color: watermark.color ?? WATERMARK_COLOR, size, width: unit * size, degrees: diagonal ? -45 : 0 };
}
