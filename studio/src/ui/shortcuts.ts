export type CanvasAction = "save" | "undo" | "redo" | "selectAll" | "duplicate" | "group" | "ungroup" | "front" | "back" | "fit" | "actual" | "editText";

const TYPING = "input,textarea,select,[contenteditable]:not([contenteditable='false'])";
/** Checkboxes and buttons take no text, so shortcuts keep working there. */
export const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && !!target.closest(TYPING) && !(target instanceof HTMLInputElement && ["checkbox", "radio", "range", "button"].includes(target.type));

/** One shortcut table for the three editors. Copy and paste use the browser's own clipboard events. */
export function canvasAction(event: Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">): CanvasAction | null {
  if (event.altKey) return null;
  const key = event.key.toLowerCase();
  if (event.ctrlKey || event.metaKey) {
    if (event.shiftKey) return key === "z" ? "redo" : key === "g" ? "ungroup" : null;
    if (event.code === "BracketRight" || key === "]") return "front";
    if (event.code === "BracketLeft" || key === "[") return "back";
    const plain: Record<string, CanvasAction> = { s: "save", z: "undo", y: "redo", a: "selectAll", d: "duplicate", g: "group", e: "editText" };
    return plain[key] ?? null;
  }
  // The digit row, so the shortcut works on layouts that write another sign with Shift.
  if (event.shiftKey) return event.code === "Digit1" ? "fit" : event.code === "Digit0" ? "actual" : null;
  return null;
}
