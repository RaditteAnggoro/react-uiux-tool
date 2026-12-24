import { useRef, type KeyboardEvent } from "react";

const TYPING = "input,textarea,select,[contenteditable]:not([contenteditable='false'])";

/**
 * Tab on the canvas hides or shows the side panels, but only after a press on the canvas.
 * Without a press, Tab keeps moving focus; Shift+Tab always does and also ends this mode.
 */
export function useCanvasTab(toggle: () => void) {
  const pressed = useRef(false);
  return {
    onPointerDownCapture: () => { pressed.current = true; },
    onKeyDownCapture: (event: KeyboardEvent<HTMLElement>) => {
      if (event.key !== "Tab" || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.shiftKey) { pressed.current = false; return; }
      if (!pressed.current || (event.target as HTMLElement).closest(TYPING)) return;
      event.preventDefault();
      event.stopPropagation();
      toggle();
    },
    onBlur: (event: React.FocusEvent<HTMLElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) pressed.current = false;
    },
  };
}

const ZOOM_KEY = "uiux-report-zoom";
type Zoom = number | "page" | "width";
const valid = (value: unknown): value is Zoom => value === "page" || value === "width" || (typeof value === "number" && value >= 0.1 && value <= 3);
function zooms(): Record<string, Zoom> {
  try {
    const saved = JSON.parse(localStorage.getItem(ZOOM_KEY) ?? "{}") as Record<string, unknown>;
    return Object.fromEntries(Object.entries(saved).filter((entry): entry is [string, Zoom] => valid(entry[1])));
  } catch { return {}; }
}
export const rememberedZoom = (file: string): Zoom | undefined => zooms()[file];
/** Keeps the last 50 files. */
export function rememberZoom(file: string, zoom: Zoom) {
  const { [file]: _previous, ...others } = zooms();
  try { localStorage.setItem(ZOOM_KEY, JSON.stringify(Object.fromEntries([...Object.entries(others).slice(-49), [file, zoom]]))); } catch { /* Best-effort. */ }
}
