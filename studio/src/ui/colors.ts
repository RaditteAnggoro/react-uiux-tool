import { useSyncExternalStore } from "react";
import { read, write } from "./panel";

const HEX = /^#[0-9a-f]{6}$/i;
export const isHex = (value: unknown): value is string => typeof value === "string" && HEX.test(value);

/** `#rgb` and `#rrggbb`, with or without the `#`, as `#rrggbb`. */
export function hexColor(text: string): string | null {
  const digits = /^\s*#?([0-9a-f]{3}|[0-9a-f]{6})\s*$/i.exec(text)?.[1];
  if (!digits) return null;
  return `#${digits.length === 3 ? [...digits].map((digit) => digit + digit).join("") : digits}`.toLowerCase();
}
export const toRgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as [number, number, number];
export const fromRgb = (rgb: readonly number[]) =>
  `#${rgb.map((part) => Math.max(0, Math.min(255, Math.round(part))).toString(16).padStart(2, "0")).join("")}`;

let brush: CanvasRenderingContext2D | null = null;
/** An opaque CSS colour as `#rrggbb`. Anything else, such as a gradient or a see-through colour, gives `null`. */
export function cssHex(value: string): string | null {
  if (!CSS.supports("color", value)) return null;
  brush ??= document.createElement("canvas").getContext("2d");
  if (!brush) return null;
  brush.fillStyle = "#000000";
  brush.fillStyle = value;
  return isHex(brush.fillStyle) ? brush.fillStyle : null;
}

export interface Swatch {
  name: string;
  /** What is written: the colour itself, or a reference such as `var(--brand)`. */
  value: string;
  /** What is drawn. */
  color: string;
}

export interface ColorTarget {
  id: "text" | "fill" | "border";
  /** `null` when the selected objects differ, `undefined` when none has a colour of its own. */
  value: unknown;
  disabled?: boolean;
}

/** Follows `var(--name)` to the colour that the project's own declarations give it. */
export function resolveVariable(value: string, variables: ReadonlyMap<string, string>): string {
  let text = value;
  for (let step = 0; step < 8 && text.includes("var("); step++)
    text = text.replace(/var\(\s*(--[\w-]+)\s*(?:,([^()]*))?\)/g, (_, name: string, fallback?: string) => variables.get(name) ?? fallback?.trim() ?? "");
  return text.trim();
}

const KEY = "uiux-recent-colors", LIMIT = 12;
const listeners = new Set<() => void>();
let recent: readonly string[] | null = null;
function load(): readonly string[] {
  if (recent) return recent;
  try {
    const saved: unknown = JSON.parse(read(KEY) ?? "[]");
    recent = Array.isArray(saved) ? saved.filter(isHex).slice(0, LIMIT) : [];
  } catch { recent = []; }
  return recent;
}
export function rememberColor(value: string) {
  const hex = hexColor(value);
  if (!hex || load()[0] === hex) return;
  recent = [hex, ...load().filter((color) => color !== hex)].slice(0, LIMIT);
  write(KEY, JSON.stringify(recent));
  listeners.forEach((listener) => listener());
}
export const useRecentColors = () => useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, load);

type EyeDropperWindow = { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } };
/** Safari and Firefox have no eyedropper; its buttons stay hidden there. */
export const canPickColor = () => typeof (window as EyeDropperWindow).EyeDropper === "function";
/** Has to run from a click. `null` when the user stops with Escape. */
export async function pickColor(): Promise<string | null> {
  const Picker = (window as EyeDropperWindow).EyeDropper;
  if (!Picker) return null;
  try { return hexColor((await new Picker().open()).sRGBHex); } catch { return null; }
}
