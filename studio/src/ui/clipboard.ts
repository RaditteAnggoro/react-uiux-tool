const TYPE = "application/x-uiux-objects";
/** The objects stay in this window. The system clipboard only holds a random mark, so other data there is never read as objects. */
let held: { mark: string; onClipboard: boolean; kind: string; value: unknown } | null = null;

export function holdObjects(kind: string, value: unknown, clipboard?: DataTransfer | null) {
  const mark = crypto.randomUUID();
  clipboard?.setData(TYPE, mark);
  held = { mark, onClipboard: !!clipboard || copyMark(mark), kind, value };
}

/** A menu has no copy event of its own. Without the mark, something older on the clipboard would look like the last copy. */
function copyMark(mark: string): boolean {
  let copied = false;
  const write = (event: ClipboardEvent) => {
    event.stopImmediatePropagation();
    event.preventDefault();
    event.clipboardData?.setData(TYPE, mark);
    copied = !!event.clipboardData;
  };
  window.addEventListener("copy", write, true);
  try { return document.execCommand("copy") && copied; }
  finally { window.removeEventListener("copy", write, true); }
}

/** With a clipboard, objects are returned only while they are still the last thing that was copied. */
export function heldObjects<T>(kind: string, clipboard?: DataTransfer | null): T | null {
  if (held?.kind !== kind) return null;
  if (clipboard && held.onClipboard && clipboard.getData(TYPE) !== held.mark) return null;
  return held.value as T;
}
