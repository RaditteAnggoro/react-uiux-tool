import { useEffect, useRef, type KeyboardEvent, type MouseEvent as ReactMouseEvent } from "react";
import { flushSync } from "react-dom";
import { DRAG_START_PX, type Box } from "../canvas/geometry";
import { isTyping } from "./shortcuts";

const TYPING = "input,textarea,select,[contenteditable]:not([contenteditable='false'])";
/** Wheel movement for one zoom step. A pinch arrives as many small wheel events. */
const WHEEL_STEP = 40;

/** Turns Ctrl+scroll and pinch into whole zoom steps. */
export function wheelZoom(step: (direction: 1 | -1) => void) {
  let rest = 0;
  return (event: Pick<WheelEvent, "deltaY">) => {
    if (Math.sign(event.deltaY) !== Math.sign(rest)) rest = 0;
    rest += event.deltaY;
    if (Math.abs(rest) < WHEEL_STEP) return;
    step(rest < 0 ? 1 : -1);
    rest = 0;
  };
}

/**
 * Holding Space, or the hand tool, pans the canvas; Ctrl+scroll or a pinch zooms around the pointer.
 * `page` selects the drawn page inside the scroll area.
 */
export function useCanvasView(area: HTMLElement | null, page: string, onZoom: (direction: 1 | -1) => void, hand = false) {
  const zoom = useRef(onZoom);
  zoom.current = onZoom;
  useEffect(() => {
    if (!area) return;
    let held = hand, panned = false, pan: { id: number; x: number; y: number; left: number; top: number } | null = null;
    const show = () => { if (pan) area.dataset.pan = "active"; else if (held) area.dataset.pan = "ready"; else delete area.dataset.pan; };
    const release = () => { held = hand; pan = null; show(); };
    const stop = (event: Event) => { event.preventDefault(); event.stopPropagation(); };
    const down = (event: globalThis.KeyboardEvent) => {
      if (event.key !== " " || event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return;
      const target = event.target as HTMLElement;
      if (target !== document.body && !area.contains(target)) return;
      // A focused button in the canvas still gets its own Space press, unless the canvas was moved meanwhile.
      if (!target.closest("button")) event.preventDefault();
      if (!held) panned = false;
      held = true;
      show();
    };
    const up = (event: globalThis.KeyboardEvent) => {
      if (event.key !== " " || !held) return;
      if (panned) event.preventDefault();
      release();
    };
    const press = (event: PointerEvent) => {
      if (!held || !event.isPrimary || event.button !== 0) return;
      stop(event);
      pan = { id: event.pointerId, x: event.clientX, y: event.clientY, left: area.scrollLeft, top: area.scrollTop };
      panned = true;
      show();
    };
    const move = (event: PointerEvent) => {
      if (pan?.id !== event.pointerId) return;
      area.scrollLeft = pan.left - (event.clientX - pan.x);
      area.scrollTop = pan.top - (event.clientY - pan.y);
    };
    const lift = (event: PointerEvent) => { if (pan?.id === event.pointerId) { pan = null; show(); } };
    const swallow = (event: Event) => { if (held || pan) stop(event); };
    const turn = wheelZoom((direction) => zoom.current(direction));
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const before = area.querySelector(page)?.getBoundingClientRect();
      flushSync(() => turn(event));
      const after = area.querySelector(page)?.getBoundingClientRect();
      if (!before?.width || !before.height || !after || after.width === before.width) return;
      area.scrollLeft += after.left + (event.clientX - before.left) / before.width * after.width - event.clientX;
      area.scrollTop += after.top + (event.clientY - before.top) / before.height * after.height - event.clientY;
    };
    show();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", release);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", lift);
    window.addEventListener("pointercancel", lift);
    area.addEventListener("pointerdown", press, true);
    area.addEventListener("mousedown", swallow, true);
    area.addEventListener("click", swallow, true);
    area.addEventListener("wheel", wheel, { passive: false });
    return () => {
      delete area.dataset.pan;
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", release);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", lift);
      window.removeEventListener("pointercancel", lift);
      area.removeEventListener("pointerdown", press, true);
      area.removeEventListener("mousedown", swallow, true);
      area.removeEventListener("click", swallow, true);
      area.removeEventListener("wheel", wheel);
    };
  }, [area, page, hand]);
}

/** Follows a press until it is released. `show` gets the box relative to `area`, `done` gets it on the screen. Escape ends it without `done`. */
function dragBox(event: Pick<MouseEvent, "clientX" | "clientY">, area: HTMLElement, show: (box: Box | null) => void, done: (box: Box) => void) {
  const { left, top } = area.getBoundingClientRect(), startX = event.clientX, startY = event.clientY;
  const boxTo = (to: { clientX: number; clientY: number }): Box => ({
    x: Math.min(startX, to.clientX), y: Math.min(startY, to.clientY), width: Math.abs(to.clientX - startX), height: Math.abs(to.clientY - startY),
  });
  const move = (moveEvent: MouseEvent) => {
    const box = boxTo(moveEvent);
    show({ ...box, x: box.x - left, y: box.y - top });
  };
  const stop = () => {
    window.removeEventListener("mousemove", move);
    window.removeEventListener("mouseup", up);
    window.removeEventListener("keydown", cancel, true);
    window.removeEventListener("blur", stop);
    show(null);
  };
  const cancel = (keyEvent: globalThis.KeyboardEvent) => { if (keyEvent.key === "Escape") { keyEvent.stopPropagation(); stop(); } };
  const up = (upEvent: MouseEvent) => { stop(); done(boxTo(upEvent)); };
  window.addEventListener("mousemove", move);
  window.addEventListener("mouseup", up);
  window.addEventListener("keydown", cancel, true);
  window.addEventListener("blur", stop);
}

/**
 * Draws a selection rectangle from a press on empty canvas. `show` gets it relative to `area`,
 * `done` the matching elements that it touches. Escape ends it without a selection.
 */
export function dragMarquee(event: ReactMouseEvent, area: HTMLElement, selector: string, show: (box: Box | null) => void, done: (touched: HTMLElement[]) => void) {
  dragBox(event, area, show, (box) => {
    if (box.width < DRAG_START_PX || box.height < DRAG_START_PX) return;
    done([...area.querySelectorAll<HTMLElement>(selector)].filter((element) => {
      const bounds = element.getBoundingClientRect();
      return bounds.left < box.x + box.width && bounds.right > box.x && bounds.top < box.y + box.height && bounds.bottom > box.y;
    }));
  });
}

/** A box drawn with one of the tools, measured inside the section it starts in. A plain click has no `size`. */
export interface Drawn { band: string; x: number; y: number; size: { width: number; height: number } | null }

/**
 * While `active`, a press in `area` draws a new object instead of touching the ones that are there.
 * `page` holds the outline and `bandSelector` finds the sections, whose id is in `data-<bandKey>`.
 */
export function useDrawing(area: HTMLElement | null, active: boolean, options: {
  page: () => HTMLElement | null; bandSelector: string; bandKey: string; scale: number;
  show: (box: Box | null) => void; done: (drawn: Drawn) => void;
}) {
  const latest = useRef(options);
  latest.current = options;
  useEffect(() => {
    if (!area || !active) return;
    const stop = (event: Event) => { event.preventDefault(); event.stopPropagation(); };
    const press = (event: MouseEvent) => {
      const { page, bandSelector, bandKey, show } = latest.current, sheet = page();
      if (event.button !== 0 || !sheet) return;
      const bounds = area.getBoundingClientRect();
      // A press on a scrollbar only scrolls.
      if (event.clientX > bounds.left + area.clientWidth || event.clientY > bounds.top + area.clientHeight) return;
      stop(event);
      const band = [...sheet.querySelectorAll<HTMLElement>(bandSelector)].find((item) => {
        const box = item.getBoundingClientRect();
        return event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
      });
      if (!band) return;
      dragBox(event, sheet, show, (box) => {
        const origin = band.getBoundingClientRect(), { scale, done } = latest.current;
        const moved = box.width >= DRAG_START_PX || box.height >= DRAG_START_PX;
        done({ band: band.dataset[bandKey]!, x: Math.max(0, (box.x - origin.left) / scale), y: Math.max(0, (box.y - origin.top) / scale),
          size: moved ? { width: box.width / scale, height: box.height / scale } : null });
      });
    };
    // Objects start their own drag from the pointer event, and select on the click that ends this press.
    const quiet = (event: Event) => { if ((event as MouseEvent).button === 0) event.stopPropagation(); };
    area.dataset.draw = "true";
    area.addEventListener("pointerdown", quiet, true);
    area.addEventListener("mousedown", press, true);
    area.addEventListener("click", stop, true);
    area.addEventListener("dblclick", stop, true);
    return () => {
      delete area.dataset.draw;
      area.removeEventListener("pointerdown", quiet, true);
      area.removeEventListener("mousedown", press, true);
      area.removeEventListener("click", stop, true);
      area.removeEventListener("dblclick", stop, true);
    };
  }, [area, active]);
}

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
