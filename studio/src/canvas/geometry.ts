// Copyright (c) 2026 RA. MIT License.
export interface Box { x: number; y: number; width: number; height: number }
export interface OffsetRange { min: number; max: number }

export const clampOffset = (value: number, range: OffsetRange) => Math.min(range.max, Math.max(range.min, value));

/**
 * How far a whole selection can move inside an area. One range for all objects keeps their
 * spacing. An object that already sits outside is not pulled in, only kept from going further.
 */
export function groupOffsetRange(boxes: Box[], area: { width: number; height: number }): { x: OffsetRange; y: OffsetRange } {
  const range = (start: number, end: number, limit: number) => ({ min: Math.min(0, -start) + 0, max: Math.max(0, limit - end) });
  return {
    x: range(Math.min(...boxes.map((box) => box.x)), Math.max(...boxes.map((box) => box.x + box.width)), area.width),
    y: range(Math.min(...boxes.map((box) => box.y)), Math.max(...boxes.map((box) => box.y + box.height)), area.height),
  };
}
