import type { ReportElement } from "./types.js";

export const LINE_STYLES = ["solid", "dashed", "dotted"] as const;

export interface LineStroke {
  vertical: boolean;
  /** Millimetres. */
  thickness: number;
  /** Always `#rrggbb`, which every output understands. */
  color: string;
  /** Millimetres of ink and of space, or `null` for a solid line. */
  dash: [number, number] | null;
}

function solidColor(value: unknown): string {
  const hex = typeof value === "string" ? /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(value)?.[1] : undefined;
  if (!hex) return "#CBD5E1";
  return `#${hex.length < 6 ? [...hex.slice(0, 3)].map((digit) => digit + digit).join("") : hex.slice(0, 6)}`;
}

/** How a line looks, for Design, HTML and PDF alike. The long side of its box is the direction, the short side the thickness. */
export function lineStroke({ box, props }: Pick<ReportElement, "box" | "props">): LineStroke {
  const vertical = box.height > box.width, thickness = Math.min(box.width, box.height);
  const mm = (value: number) => Math.round(value * 100) / 100;
  return {
    vertical, thickness, color: solidColor(props.borderColor ?? props.color),
    dash: props.lineStyle === "dashed" ? [mm(Math.max(1.6, thickness * 4)), mm(Math.max(1, thickness * 2.5))]
      : props.lineStyle === "dotted" ? [mm(Math.max(0.2, thickness)), mm(Math.max(0.6, thickness * 1.5))] : null,
  };
}

/** The CSS background that fills the box of a line. `size` writes a length in millimetres. */
export function lineBackground({ vertical, color, dash }: LineStroke, size: (mm: number) => string): string {
  if (!dash) return color;
  const [on, off] = dash;
  return `repeating-linear-gradient(to ${vertical ? "bottom" : "right"},${color} 0 ${size(on)},transparent ${size(on)} ${size(on + off)})`;
}
