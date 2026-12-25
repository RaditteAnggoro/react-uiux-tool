import { firstValue } from "./data.js";
import type { ReportElement } from "./types.js";

/** Base64 text of 2 MiB, the limit of a picture that the report itself holds, and the start of its data URI. */
const MAX_LENGTH = 2_796_230;
const DATA_URI = /^data:image\/[a-z0-9.+-]+;base64,/i;
/** The first bytes of each format in base64. They decide, not the type that the data claims. */
const SIGNATURES = [["iVBORw0KGgo", "png"], ["/9j/", "jpeg"], ["UklGR", "webp"]] as const;

/** The format of a picture in the data. Reads only the start, so it is cheap for a long value. */
export function dataImageKind(value: unknown): "png" | "jpeg" | "webp" | null {
  if (typeof value !== "string") return null;
  const start = value.slice(0, 120).trimStart().replace(DATA_URI, "").trimStart();
  return SIGNATURES.find(([signature]) => start.startsWith(signature))?.[1] ?? null;
}

/** A picture from the data as a safe data URI: base64 of a PNG, JPEG or WebP, with or without the data URI prefix. */
export function dataImage(value: unknown): string | null {
  const kind = dataImageKind(value);
  if (!kind || (value as string).length > MAX_LENGTH) return null;
  const base64 = (value as string).trimStart().replace(DATA_URI, "").replace(/\s+/g, "");
  return /^[A-Za-z0-9+/]+={0,2}$/.test(base64) ? `data:image/${kind};base64,${base64}` : null;
}

/** The data field of a picture that comes from the data. */
export const imagePath = (element: ReportElement): string =>
  typeof element.bindings?.path === "string" ? element.bindings.path.trim() : "";

/**
 * The picture an image object shows. With a data field only the data decides: a branch
 * without a signature must not get the signature that was chosen for another one.
 */
export function reportImage(element: ReportElement, data: Record<string, unknown> | undefined): string {
  const path = imagePath(element);
  if (path) return dataImage(firstValue(data, path)) ?? "";
  return typeof element.props.src === "string" ? element.props.src : "";
}
