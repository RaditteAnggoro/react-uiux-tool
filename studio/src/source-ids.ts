import type { JsxElement, SourcePatch } from "../../src/engine/types";

type Change = Pick<SourcePatch, "before" | "after" | "file"> & Partial<Pick<SourcePatch, "operation">>;

const identity = (element: JsxElement) =>
  element.props
    .filter(
      (prop) =>
        /^(?:id|name|fromName|toName|[A-Za-z_$][\w$]*(?:Id|ID))$/.test(prop.name) &&
        ["string", "number", "boolean"].includes(typeof prop.value),
    )
    .map((prop) => `${prop.name}:${String(prop.value)}`)
    .sort()
    .join("|");

/**
 * Source ids contain an offset, so every edit moves the ids behind it. Returns a lookup
 * from an id before the change to the same object afterwards, or null when it is gone.
 */
export function createIdRemap(before: readonly JsxElement[], after: readonly JsxElement[], change?: Change) {
  const previous = new Map(before.map((element) => [element.id, element]));
  const next = new Map(after.map((element) => [element.id, element]));
  const sameOrder = new Map<string, string>();
  let prefix = 0;
  let suffix = 0;
  if (change) {
    const inFile = (elements: readonly JsxElement[]) => elements
      .filter((element) => element.source.file === change.file)
      .sort((left, right) => left.source.start - right.source.start);
    const old = inFile(before);
    const current = inFile(after);
    // A property edit can touch many places at once but keeps every object in its order.
    if (change.operation !== "move" && old.length === current.length &&
        old.every((element, index) => element.tag === current[index]!.tag))
      old.forEach((element, index) => sameOrder.set(element.id, current[index]!.id));
    const { before: from, after: to } = change;
    while (prefix < from.length && prefix < to.length && from[prefix] === to[prefix]) prefix++;
    while (suffix < from.length - prefix && suffix < to.length - prefix &&
      from[from.length - suffix - 1] === to[to.length - suffix - 1]) suffix++;
  }
  return (id: string | null): string | null => {
    if (!id) return null;
    const old = previous.get(id);
    if (change && old?.source.file === change.file) {
      if (sameOrder.size) return sameOrder.get(id) ?? null;
      const start = old.source.start;
      const nextStart = start < prefix
        ? start
        : start >= change.before.length - suffix ? start + change.after.length - change.before.length : null;
      if (nextStart === null) return null;
      const candidate = next.get(`${old.source.file}:${nextStart}`);
      return candidate?.tag === old.tag ? candidate.id : null;
    }
    if (next.has(id)) return id;
    if (!old) return null;
    const candidates = after.filter(
      (element) => element.source.file === old.source.file && element.tag === old.tag,
    );
    const oldIdentity = identity(old);
    const identified = oldIdentity ? candidates.filter((candidate) => identity(candidate) === oldIdentity) : [];
    return (identified.length ? identified : candidates).sort(
      (left, right) =>
        Math.abs(left.source.start - old.source.start) - Math.abs(right.source.start - old.source.start),
    )[0]?.id ?? null;
  };
}

/**
 * Translates between ids in the open preview page and ids in the current draft. The page
 * keeps the ids it was rendered with until it reloads, while the draft moves on.
 */
export class RenderedIds {
  private files = new Map<string, Map<string, string | null>>();
  reset() {
    this.files.clear();
  }
  apply(file: string, elements: readonly JsxElement[], remap: (id: string) => string | null) {
    let ids = this.files.get(file);
    if (!ids) {
      ids = new Map(elements.filter((element) => element.source.file === file).map((element) => [element.id, element.id]));
      this.files.set(file, ids);
    }
    for (const [rendered, current] of ids) ids.set(rendered, current && remap(current));
  }
  toCurrent(id: string): string | null {
    const ids = this.files.get(id.slice(0, id.lastIndexOf(":")));
    return ids ? ids.get(id) ?? null : id;
  }
  toRendered(id: string): string | null {
    const ids = this.files.get(id.slice(0, id.lastIndexOf(":")));
    if (!ids) return id;
    for (const [rendered, current] of ids) if (current === id) return rendered;
    return null;
  }
}
