import type { JsxElement, SourcePatch } from "../../src/engine/types";

type Change = Pick<SourcePatch, "before" | "after" | "file"> & Partial<Pick<SourcePatch, "operation" | "created" | "removed">>;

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
    // Copies can sit in several places at once. Without them every object keeps its order.
    const inFile = (elements: readonly JsxElement[], left: SourcePatch["created"] = []) => elements
      .filter((element) => element.source.file === change.file && !left.some(([start, end]) => element.source.start >= start && element.source.start < end))
      .sort((left, right) => left.source.start - right.source.start);
    const old = inFile(before, change.removed);
    const current = inFile(after, change.created);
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

const MAX_VERSIONS = 12;
/** The part of a source hash that a rendered element carries. */
export const sourceVersion = (hash: string) => hash.slice(0, 10);

/**
 * Translates between ids in the open preview page and ids in the current draft. An element
 * carries the version of the source it was rendered from, so a click is understood whether it
 * comes before or after a hot update has reached the page.
 */
export class RenderedIds {
  private files = new Map<string, Map<string, Map<string, string | null>>>();
  /** The versions the open page shows. It keeps an old one for as long as it only moves objects in place. */
  shown: ReadonlySet<string> = new Set();
  apply(change: { file: string; beforeHash: string; afterHash: string }, elements: readonly JsxElement[], remap: (id: string) => string | null) {
    const versions = this.files.get(change.file) ?? new Map<string, Map<string, string | null>>();
    this.files.set(change.file, versions);
    versions.set(sourceVersion(change.beforeHash), new Map(elements.filter((element) => element.source.file === change.file).map((element) => [element.id, element.id])));
    for (const ids of versions.values()) for (const [rendered, current] of ids) ids.set(rendered, current && remap(current));
    // Undo can bring back an earlier version, whose ids then need no translation.
    versions.delete(sourceVersion(change.afterHash));
    for (const version of [...versions.keys()].slice(0, -MAX_VERSIONS)) if (!this.shown.has(version)) versions.delete(version);
  }
  toCurrent(id: string, version: unknown): string | null {
    const ids = typeof version === "string" ? this.files.get(id.slice(0, id.lastIndexOf(":")))?.get(version) : undefined;
    return ids ? ids.get(id) ?? null : id;
  }
  /** The id in every other version that the page may still show. */
  toRendered(id: string): Record<string, string> {
    const versions = this.files.get(id.slice(0, id.lastIndexOf(":"))) ?? new Map<string, Map<string, string | null>>();
    return Object.fromEntries([...versions].flatMap(([version, ids]) => {
      for (const [rendered, current] of ids) if (current === id) return [[version, rendered]];
      // The object does not exist in that version.
      return [[version, ""]];
    }));
  }
}
