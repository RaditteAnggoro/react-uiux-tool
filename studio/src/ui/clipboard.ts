const TYPE = "application/x-uiux-objects";
/** The objects stay in this window. The system clipboard only holds a random mark, so other data there is never read as objects. */
let held: { mark: string; onClipboard: boolean; kind: string; value: unknown } | null = null;

export function holdObjects(kind: string, value: unknown, clipboard?: DataTransfer | null) {
  held = { mark: crypto.randomUUID(), onClipboard: !!clipboard, kind, value };
  clipboard?.setData(TYPE, held.mark);
}

/** With a clipboard, objects are returned only while they are still the last thing that was copied. */
export function heldObjects<T>(kind: string, clipboard?: DataTransfer | null): T | null {
  if (held?.kind !== kind) return null;
  if (clipboard && held.onClipboard && clipboard.getData(TYPE) !== held.mark) return null;
  return held.value as T;
}
