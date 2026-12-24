/** Source-preserving .yrf scalar patch: only approved spans may change. */
import { hasYrfScriptField, isYrfLocalField, yrfObjectCapability } from "./capabilities.js";

export type YrfPathSegment = string | number;

export interface ScalarSpan {
  segments: YrfPathSegment[];
  path: string;
  kind: "string" | "number";
  start: number;
  end: number;
  value: string | number;
}

export type StringSpan = ScalarSpan & { kind: "string"; value: string };

export interface YrfPatchChange {
  path: string;
  start: number;
  end: number;
  before: string | number;
  after: string | number;
}

export interface YrfChange {
  objectPath: string;
  field: "caption" | "text" | "dataField" | "left" | "top" | "width" | "height" | "x1" | "y1" | "x2" | "y2";
  expected: string | number;
  value: string | number;
}

export type YrfPatchResult =
  | { ok: true; text: string; changes: YrfPatchChange[] }
  | { ok: false; error: string };

const ALLOWED_FIELDS = new Set(["caption", "text", "dataField", "left", "top", "width", "height", "x1", "y1", "x2", "y2"]);
const MAX_DIMENSION = 1_000_000;
const MAX_CAPTION = 4000;

export function formatYrfPath(segments: YrfPathSegment[]): string {
  return segments
    .map((segment, index) =>
      typeof segment === "number" ? `[${segment}]` : index === 0 ? segment : `.${segment}`,
    )
    .join("");
}

export function parseYrfPath(path: string): YrfPathSegment[] {
  const segments: YrfPathSegment[] = [];
  for (const part of path.split(".")) {
    const match = /^([A-Za-z_$][\w$-]*)((?:\[\d+\])*)$/.exec(part);
    if (!match) throw new Error(`Invalid YRF path segment: ${part}`);
    segments.push(match[1]!);
    for (const index of match[2]!.matchAll(/\[(\d+)\]/g)) {
      segments.push(Number(index[1]));
    }
  }
  return segments;
}

function decodeEscape(text: string, index: number): { value: string; next: number } {
  const char = text[index + 1];
  const simple: Record<string, string> = {
    '"': '"',
    "\\": "\\",
    "/": "/",
    b: "\b",
    f: "\f",
    n: "\n",
    r: "\r",
    t: "\t",
  };
  if (char && simple[char] !== undefined) return { value: simple[char]!, next: index + 2 };
  if (char === "u") {
    return {
      value: String.fromCharCode(parseInt(text.slice(index + 2, index + 6), 16)),
      next: index + 6,
    };
  }
  return { value: char ?? "", next: index + 2 };
}

/** Collect every JSON string and number span with its structural path. */
export interface ContainerSpan { path: string; start: number; end: number; kind: "array" | "object" }
export interface BooleanSpan { path: string; start: number; end: number; value: boolean }

export function collectScalarSpans(
  text: string,
  containers?: ContainerSpan[],
  booleans?: BooleanSpan[],
  rejectDuplicateKeys = false,
): ScalarSpan[] {
  const spans: ScalarSpan[] = [];
  let index = 0;

  const skipWhitespace = () => {
    while (index < text.length && /\s/.test(text[index]!)) index += 1;
  };

  const readString = (): { start: number; end: number; value: string } => {
    const start = index;
    index += 1;
    let value = "";
    while (index < text.length) {
      const char = text[index];
      if (char === '"') {
        index += 1;
        return { start, end: index, value };
      }
      if (char === "\\") {
        const decoded = decodeEscape(text, index);
        value += decoded.value;
        index = decoded.next;
        continue;
      }
      value += char;
      index += 1;
    }
    throw new Error("Unterminated string");
  };

  const readScalar = () => {
    const start = index;
    while (index < text.length && !/[\s,}\]]/.test(text[index]!)) index += 1;
    return { token: text.slice(start, index), start, end: index };
  };

  const parseValue = (segments: YrfPathSegment[]): void => {
    if (rejectDuplicateKeys && segments.length > 128) throw new Error("JSON exceeds the nesting limit");
    skipWhitespace();
    const char = text[index];
    if (char === "{") {
      const containerStart = index;
      const keys = rejectDuplicateKeys ? new Set<string>() : undefined;
      index += 1;
      for (;;) {
        skipWhitespace();
        if (text[index] === "}") {
          index += 1;
          containers?.push({ path: formatYrfPath(segments), start: containerStart, end: index, kind: "object" });
          return;
        }
        if (text[index] !== '"') throw new Error("Expected object key");
        const key = readString().value;
        if (keys?.has(key)) {
          const location = segments.reduce<string>((path, part) => path + `[${JSON.stringify(part)}]`, "$");
          throw new Error(`Duplicate JSON key ${JSON.stringify(key)} at ${location}`);
        }
        keys?.add(key);
        skipWhitespace();
        if (text[index] !== ":") throw new Error("Expected ':'");
        index += 1;
        parseValue([...segments, key]);
        skipWhitespace();
        if (text[index] === ",") {
          index += 1;
          continue;
        }
        if (text[index] === "}") {
          index += 1;
          containers?.push({ path: formatYrfPath(segments), start: containerStart, end: index, kind: "object" });
          return;
        }
        throw new Error("Expected ',' or '}'");
      }
    }
    if (char === "[") {
      const containerStart = index;
      index += 1;
      let counter = 0;
      for (;;) {
        skipWhitespace();
        if (text[index] === "]") {
          index += 1;
          containers?.push({ path: formatYrfPath(segments), start: containerStart, end: index, kind: "array" });
          return;
        }
        parseValue([...segments, counter]);
        counter += 1;
        skipWhitespace();
        if (text[index] === ",") {
          index += 1;
          continue;
        }
        if (text[index] === "]") {
          index += 1;
          containers?.push({ path: formatYrfPath(segments), start: containerStart, end: index, kind: "array" });
          return;
        }
        throw new Error("Expected ',' or ']'");
      }
    }
    if (char === '"') {
      const span = readString();
      spans.push({ ...span, segments, path: formatYrfPath(segments), kind: "string", value: span.value });
      return;
    }
    const { token, start, end } = readScalar();
    if (token === "true" || token === "false") {
      booleans?.push({ path: formatYrfPath(segments), start, end, value: token === "true" });
      return;
    }
    if (token === "null" || token === "") return;
    const value = Number(token);
    if (!Number.isFinite(value)) return;
    spans.push({ start, end, segments, path: formatYrfPath(segments), kind: "number", value });
  };

  parseValue([]);
  return spans;
}

export function parseUniqueJson(text: string): unknown {
  const value: unknown = JSON.parse(text);
  collectScalarSpans(text, undefined, undefined, true);
  return value;
}

export function collectStringSpans(text: string): StringSpan[] {
  return collectScalarSpans(text).filter((span): span is StringSpan => span.kind === "string");
}

/** Append to one existing band without rewriting the remainder of the source. */
export function appendYrfObject(text: string, bandPath: string, object: Record<string, unknown>): { text: string; objectPath: string } {
  const result = appendYrfObjects(text, bandPath, [object]);
  return { text: result.text, objectPath: result.objectPaths[0]! };
}

/** Add objects at the end of one band, in one change. */
export function appendYrfObjects(text: string, bandPath: string, added: Array<Record<string, unknown>>): { text: string; objectPaths: string[] } {
  if (!/^layout\.(?:(?:pages\[\d+\]\.bands\[\d+\])|reportHeader|reportFooter)$/.test(bandPath)) throw new Error("Invalid report band");
  if (!added.length) return { text, objectPaths: [] };
  const document = JSON.parse(text.replace(/^\uFEFF/, ""));
  const band = valueAtPath(document, parseYrfPath(bandPath));
  if (!band || typeof band !== "object" || !Array.isArray((band as Record<string, unknown>).objects)) throw new Error("The band does not contain an objects array");
  const objects = (band as { objects: unknown[] }).objects;
  const spans: ContainerSpan[] = [];
  collectScalarSpans(text, spans);
  const matches = spans.filter((span) => span.path === `${bandPath}.objects` && span.kind === "array");
  if (matches.length !== 1) throw new Error("The band has ambiguous object arrays");
  const end = matches[0]!.end - 1;
  const next = text.slice(0, end) + (objects.length ? "," : "") + added.map((object) => JSON.stringify(object)).join(",") + text.slice(end);
  JSON.parse(next.replace(/^\uFEFF/, ""));
  return { text: next, objectPaths: added.map((_, index) => `${bandPath}.objects[${objects.length + index}]`) };
}

const editableObject = (object: unknown) => !!object && typeof object === "object" && !Array.isArray(object) &&
  yrfObjectCapability(String((object as Record<string, unknown>).type)) === "visual" && !Object.keys(object).some(hasYrfScriptField);

/** Selected objects per band, with the source span of every object in that band. */
function chosenObjects(text: string, objectPaths: string[]) {
  const document = JSON.parse(text.replace(/^\uFEFF/, ""));
  const byBand = new Map<string, Set<number>>();
  for (const objectPath of objectPaths) {
    const match = /^(layout\.(?:(?:pages\[\d+\]\.bands\[\d+\])|reportHeader|reportFooter)\.objects)\[(\d+)\]$/.exec(objectPath);
    if (!match) throw new Error("Invalid report object path");
    byBand.set(match[1]!, (byBand.get(match[1]!) ?? new Set()).add(Number(match[2])));
  }
  const spans: ContainerSpan[] = [];
  collectScalarSpans(text, spans);
  return [...byBand].map(([path, chosen]) => {
    const objects = valueAtPath(document, parseYrfPath(path));
    if (!Array.isArray(objects) || [...chosen].some((index) => index >= objects.length)) throw new Error("Object not found");
    const found = objects.map((_, index) => spans.filter((span) => span.path === `${path}[${index}]` && span.kind === "object"));
    if (spans.filter((span) => span.path === path && span.kind === "array").length !== 1 || found.some((entry) => entry.length !== 1))
      throw new Error("Object array is ambiguous or contains unsupported values");
    return { path, objects: objects as unknown[], chosen, entries: found.map((entry) => entry[0]!) };
  });
}

/** Remove one object while retaining the surrounding source and every other object. */
export function removeYrfObject(text: string, objectPath: string): string {
  return removeYrfObjects(text, [objectPath]);
}

export function removeYrfObjects(text: string, objectPaths: string[]): string {
  const cuts: Array<{ start: number; end: number }> = [];
  for (const { objects, chosen, entries } of chosenObjects(text, objectPaths)) {
    if ([...chosen].some((index) => !editableObject(objects[index]))) throw new Error("Unsupported or scripted objects cannot be removed visually");
    const firstKept = entries.findIndex((_, index) => !chosen.has(index));
    if (firstKept === -1) { cuts.push({ start: entries[0]!.start, end: entries.at(-1)!.end }); continue; }
    // Each removed object takes the separator on the side of the objects that stay.
    if (firstKept > 0) cuts.push({ start: entries[0]!.start, end: entries[firstKept]!.start });
    for (const index of chosen) if (index > firstKept) cuts.push({ start: entries[index - 1]!.end, end: entries[index]!.end });
  }
  const next = cuts.sort((a, b) => b.start - a.start).reduce((result, cut) => result.slice(0, cut.start) + result.slice(cut.end), text);
  JSON.parse(next.replace(/^\uFEFF/, ""));
  return next;
}

/** Put a selection in front of or behind the rest of its band, in its present order. */
export function orderYrfObjects(text: string, objectPaths: string[], position: "front" | "back"): { text: string; objectPaths: string[] } {
  const paths: string[] = [], changes: Array<{ start: number; end: number; body: string }> = [];
  for (const { path, objects, chosen, entries } of chosenObjects(text, objectPaths)) {
    if (!objects.every(editableObject)) throw new Error("Unsupported or scripted objects cannot be reordered visually");
    const all = objects.map((_, index) => index), picked = all.filter((index) => chosen.has(index)), rest = all.filter((index) => !chosen.has(index));
    const order = position === "front" ? [...rest, ...picked] : [...picked, ...rest];
    paths.push(...picked.map((index) => `${path}[${order.indexOf(index)}]`));
    // The separators keep their places, so only the object bodies trade positions.
    if (order.some((index, at) => index !== at)) changes.push({ start: entries[0]!.start, end: entries.at(-1)!.end, body: order.map((index, at) =>
      (at ? text.slice(entries[at - 1]!.end, entries[at]!.start) : "") + text.slice(entries[index]!.start, entries[index]!.end)).join("") });
  }
  const next = changes.sort((a, b) => b.start - a.start).reduce((result, change) => result.slice(0, change.start) + change.body + result.slice(change.end), text);
  JSON.parse(next.replace(/^\uFEFF/, ""));
  return { text: next, objectPaths: paths };
}

export interface CopiedYrfObject { bandPath: string; object: Record<string, unknown> }

/** The selected objects as plain values. Unsupported and scripted objects are left out. */
export function copyYrfObjects(text: string, objectPaths: string[]): CopiedYrfObject[] {
  const document = JSON.parse(text.replace(/^\uFEFF/, ""));
  return objectPaths.flatMap((objectPath) => {
    const object = valueAtPath(document, parseYrfPath(objectPath));
    return editableObject(object) ? [{ bandPath: objectPath.replace(/\.objects\[\d+\]$/, ""), object: object as Record<string, unknown> }] : [];
  });
}

/** Paste copies next to their originals, with new names. `bandPath` puts them all in one band. */
export function pasteYrfObjects(text: string, copies: CopiedYrfObject[], offset: number, bandPath?: string): { text: string; objectPaths: string[] } {
  const names = new Set<string>();
  const collect = (value: unknown): void => {
    if (!value || typeof value !== "object") return;
    if (!Array.isArray(value) && typeof (value as { name?: unknown }).name === "string") names.add((value as { name: string }).name);
    for (const child of Object.values(value)) collect(child);
  };
  collect(JSON.parse(text.replace(/^\uFEFF/, "")));
  const byBand = new Map<string, Array<Record<string, unknown>>>();
  for (const copy of copies) {
    const object = structuredClone(copy.object);
    for (const field of ["left", "top", "x1", "x2", "y1", "y2"]) {
      const value = object[field];
      if (typeof value === "number") object[field] = value + offset;
      else if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) object[field] = String(Number(value) + offset);
    }
    if (typeof object.name === "string") {
      const base = object.name.replace(/\d+$/, "") || "object";
      let index = 1;
      while (names.has(`${base}${index}`)) index += 1;
      object.name = `${base}${index}`;
      names.add(object.name as string);
    }
    const target = bandPath ?? copy.bandPath;
    byBand.set(target, [...byBand.get(target) ?? [], object]);
  }
  const objectPaths: string[] = [];
  let next = text;
  for (const [target, objects] of byBand) {
    const result = appendYrfObjects(next, target, objects);
    next = result.text;
    objectPaths.push(...result.objectPaths);
  }
  return { text: next, objectPaths };
}

/** Reorder supported objects in their band (paint order), preserving object contents. */
export function moveYrfObject(
  text: string,
  objectPath: string,
  position: "front" | "back" | "up" | "down",
): { text: string; objectPath: string } {
  const match = /^(layout\.(?:(?:pages\[\d+\]\.bands\[\d+\])|reportHeader|reportFooter)\.objects)\[(\d+)\]$/.exec(objectPath);
  if (!match) throw new Error("Invalid report object path");
  const document = JSON.parse(text.replace(/^\uFEFF/, ""));
  const objects = valueAtPath(document, parseYrfPath(match[1]!));
  if (!Array.isArray(objects) || Number(match[2]) >= objects.length) throw new Error("Object not found");
  for (const object of objects) {
    if (!object || typeof object !== "object" || Array.isArray(object) || yrfObjectCapability(String((object as Record<string, unknown>).type)) !== "visual" || Object.keys(object).some(hasYrfScriptField)) throw new Error("Unsupported or scripted objects cannot be reordered visually");
  }
  const index = Number(match[2]);
  const target = position === "front" ? objects.length - 1 : position === "back" ? 0 : position === "up" ? index - 1 : index + 1;
  if (target < 0 || target >= objects.length || target === index) return { text, objectPath };
  const spans: ContainerSpan[] = [];
  collectScalarSpans(text, spans);
  const entries = objects.map((_, entryIndex) => spans.filter((span) => span.path === `${match[1]}[${entryIndex}]` && span.kind === "object"));
  if (entries.some((entry) => entry.length !== 1)) throw new Error("Object array is ambiguous");
  const entrySpans = entries.map((entry) => entry[0]!);
  const texts = entrySpans.map((span) => text.slice(span.start, span.end));
  const order = [...texts];
  const [moved] = order.splice(index, 1);
  if (moved === undefined) throw new Error("Object not found");
  order.splice(target, 0, moved);
  const start = entrySpans[0]!.start;
  const end = entrySpans[entrySpans.length - 1]!.end;
  const next = text.slice(0, start) + order.join(",") + text.slice(end);
  JSON.parse(next.replace(/^\uFEFF/, ""));
  return { text: next, objectPath: `${match[1]}[${target}]` };
}

/** Change an existing immediate scalar on one report object, preserving other bytes. */
export function setYrfObjectScalar(text: string, objectPath: string, field: string, value: string | number | boolean): string {
  if (!/^layout\.(?:(?:pages\[\d+\]\.bands\[\d+\])|reportHeader|reportFooter)\.objects\[\d+\]$/.test(objectPath) || !/^[A-Za-z_$][\w$-]*$/.test(field) || field === "type") throw new Error("Invalid object property");
  if (typeof value === "number" && !Number.isFinite(value)) throw new Error("Invalid property value");
  const document = JSON.parse(text.replace(/^\uFEFF/, ""));
  const object = valueAtPath(document, parseYrfPath(objectPath));
  if (!object || typeof object !== "object" || Array.isArray(object)) throw new Error("Object not found");
  const properties = object as Record<string, unknown>;
  const kind = String(properties.type);
  const localField = isYrfLocalField(kind, field, properties[field], properties.formatType) && isYrfLocalField(kind, field, value, properties.formatType);
  if ((!localField && yrfObjectCapability(kind) !== "visual") || hasYrfScriptField(field) || Object.keys(object).some(hasYrfScriptField)) throw new Error("Unsupported object or script property cannot be edited visually");
  const imageData = field === "data" && (object as Record<string, unknown>).type === "image" && typeof value === "string" && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value) && value.length <= 2_796_230;
  if (typeof value === "string" && value.length > 4000 && !imageData) throw new Error("Invalid property value");
  const booleanSpans: BooleanSpan[] = [];
  const containers: ContainerSpan[] = [];
  const scalarSpans = collectScalarSpans(text, containers, booleanSpans);
  const matches = [...scalarSpans, ...booleanSpans].filter((span) => span.path === `${objectPath}.${field}`);
  const newBackStyle = field === "backStyle" && value === "1" && ["label", "textbox"].includes(kind);
  const newStyle = field === "style" && typeof value === "string" && ["label", "textbox", "line", "shape", "image"].includes(String((object as Record<string, unknown>).type));
  if (matches.length === 0 && (imageData || newStyle || newBackStyle) && !(field in object)) {
    const objectSpans = containers.filter((span) => span.path === objectPath && span.kind === "object");
    if (objectSpans.length !== 1) throw new Error("Ambiguous object");
    const end = objectSpans[0]!.end - 1;
    const next = text.slice(0, end) + (Object.keys(object).length ? "," : "") + JSON.stringify(field) + ":" + JSON.stringify(value) + text.slice(end);
    JSON.parse(next.replace(/^\uFEFF/, ""));
    return next;
  }
  if (matches.length !== 1 || typeof matches[0]!.value !== typeof value) throw new Error("Property is missing, duplicated, or has the wrong type");
  const span = matches[0]!;
  const next = text.slice(0, span.start) + JSON.stringify(value) + text.slice(span.end);
  JSON.parse(next.replace(/^\uFEFF/, ""));
  return next;
}

export function valueAtPath(value: unknown, segments: YrfPathSegment[]): unknown {
  let current: unknown = value;
  for (const segment of segments) {
    if (typeof segment === "number") {
      if (!Array.isArray(current)) return undefined;
      current = current[segment];
    } else {
      if (typeof current !== "object" || current === null) return undefined;
      current = (current as Record<string, unknown>)[segment];
    }
  }
  return current;
}

function serialise(value: string | number): string {
  return typeof value === "number" ? String(value) : JSON.stringify(value);
}

function validateChange(change: YrfChange): string | null {
  if (!ALLOWED_FIELDS.has(change.field)) {
    return `Field "${change.field}" is not allowed`;
  }
  if (change.field === "caption" || change.field === "text" || change.field === "dataField") {
    if (typeof change.value !== "string") return "Caption must be a string";
    if (change.value.length > MAX_CAPTION) return "Caption is too long";
    return null;
  }
  if (typeof change.value !== "number" || !Number.isFinite(change.value)) {
    return "Geometry values must be finite numbers";
  }
  if (Math.abs(change.value) > MAX_DIMENSION) return "Geometry value is out of range";
  if ((change.field === "width" || change.field === "height") && change.value < 0) return "Width and height must not be negative";
  return null;
}

/** Every object may move in one save; the cap only bounds a malformed request. */
export const YRF_MAX_CHANGES = 20_000;

/** Apply an ordered set of allowlisted scalar patches, preserving every other byte. */
export function applyYrfChanges(text: string, changes: YrfChange[]): YrfPatchResult {
  if (changes.length === 0) return { ok: false, error: "No changes requested" };
  if (changes.length > YRF_MAX_CHANGES) return { ok: false, error: `Too many changes in one save (limit ${YRF_MAX_CHANGES})` };
  const applied: YrfPatchChange[] = [];
  const touched = new Set<string>();
  let document: unknown;
  try { document = parseUniqueJson(text.replace(/^\uFEFF/, "")); }
  catch (error) { return { ok: false, error: error instanceof Error ? error.message : "Invalid YRF JSON" }; }

  let spans: ScalarSpan[];
  try {
    spans = collectScalarSpans(text);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Unable to parse .yrf" };
  }
  const byPath = new Map<string, ScalarSpan[]>();
  for (const span of spans) {
    const entries = byPath.get(span.path);
    if (entries) entries.push(span); else byPath.set(span.path, [span]);
  }

  for (const change of changes) {
    const invalid = validateChange(change);
    if (invalid) return { ok: false, error: invalid };
    if (!/^layout\.(?:(?:pages\[\d+\]\.bands\[\d+\])|reportHeader|reportFooter)\.objects\[\d+\]$/.test(change.objectPath))
      return { ok: false, error: "Only inspected report objects can be edited" };
    const object = valueAtPath(document, parseYrfPath(change.objectPath));
    if (!object || typeof object !== "object" || Array.isArray(object)) return { ok: false, error: "Report object not found" };
    const kind = (object as Record<string, unknown>).type;
    const localField = typeof kind === "string" && isYrfLocalField(kind, change.field, change.expected) && isYrfLocalField(kind, change.field, change.value);
    if (typeof kind !== "string" || (!localField && yrfObjectCapability(kind) !== "visual")) return { ok: false, error: "Unsupported report object type" };
    if (Object.keys(object).some(hasYrfScriptField)) return { ok: false, error: "Scripted objects cannot be edited visually" };
    if (change.field === "caption" && kind !== "label" && kind !== "textbox") return { ok: false, error: "Caption is only editable for label or textbox objects" };
    if ((change.field === "text" || change.field === "dataField") && kind !== "textbox") return { ok: false, error: "Text and data fields are only editable for textbox objects" };
    if (["x1", "y1", "x2", "y2"].includes(change.field) && kind !== "line") return { ok: false, error: "Endpoints are only editable for line objects" };
    const segments = parseYrfPath(`${change.objectPath}.${change.field}`);
    const targetPath = formatYrfPath(segments);
    if (touched.has(targetPath)) return { ok: false, error: `Duplicate change for ${targetPath}` };

    const matches = byPath.get(targetPath) ?? [];
    if (matches.length > 1) return { ok: false, error: `Duplicate property ${targetPath} is unsupported` };
    const span = matches[0];
    if (!span) return { ok: false, error: `Property ${targetPath} was not found` };
    if (span.kind !== (typeof change.value === "number" ? "number" : "string")) {
      return { ok: false, error: `Property ${targetPath} has an unexpected type` };
    }
    const expectedMatches =
      typeof span.value === "number"
        ? typeof change.expected === "number" && span.value === change.expected
        : span.value === change.expected;
    if (!expectedMatches) {
      return { ok: false, error: `${targetPath} changed on disk; reopen the file` };
    }

    applied.push({
      path: targetPath,
      start: span.start,
      end: span.end,
      before: span.value,
      after: change.value,
    });
    touched.add(targetPath);
  }

  // Splice in source order so every offset still refers to the original text.
  let current = "", cursor = 0;
  for (const entry of [...applied].sort((left, right) => left.start - right.start)) {
    current += text.slice(cursor, entry.start) + serialise(entry.after);
    cursor = entry.end;
  }
  current += text.slice(cursor);

  // Every span that is not part of this patch batch must keep its value.
  const after = collectScalarSpans(current);
  if (after.length !== spans.length) return { ok: false, error: "Patch would change the document structure" };
  for (let position = 0; position < spans.length; position += 1) {
    const before = spans[position]!;
    const changed = after[position]!;
    if (before.path !== changed.path) return { ok: false, error: "Patch shifted unrelated fields" };
    if (touched.has(before.path)) continue;
    if (before.kind !== changed.kind || before.value !== changed.value) {
      return { ok: false, error: "Patch would change unrelated values" };
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(current.replace(/^\uFEFF/, ""));
  } catch {
    return { ok: false, error: "Patched document is not valid JSON" };
  }
  for (const change of changes) {
    const segments = parseYrfPath(`${change.objectPath}.${change.field}`);
    if (valueAtPath(parsed, segments) !== change.value) {
      return { ok: false, error: "Patched value does not round-trip" };
    }
  }
  return { ok: true, text: current, changes: applied };
}

/** Backwards-compatible single caption patch helper. */
export function previewYrfPatch(input: {
  text: string;
  objectPath: string;
  expectedCaption: string;
  caption: string;
}): { ok: true; text: string; change: YrfPatchChange } | { ok: false; error: string } {
  const result = applyYrfChanges(input.text, [
    {
      objectPath: input.objectPath.replace(/\.caption$/, ""),
      field: "caption",
      expected: input.expectedCaption,
      value: input.caption,
    },
  ]);
  if (!result.ok) return result;
  return { ok: true, text: result.text, change: result.changes[0]! };
}
