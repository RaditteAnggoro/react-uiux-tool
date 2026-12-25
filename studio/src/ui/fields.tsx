import { useEffect, useId, useRef, useState, type ChangeEvent, type KeyboardEvent, type RefObject } from "react";
import { flushSync } from "react-dom";
import { isHex, rememberColor } from "./colors";
import "./ui.css";

const text = (value: number | null) => value === null ? "" : String(Math.round(value * 1000) / 1000);

/**
 * The canvas reacts to the press itself, before a field would lose focus, so the value being typed is applied first.
 */
function useCommitOnPress(editing: boolean, input: RefObject<HTMLElement | null>, commit: () => void) {
  const latest = useRef(commit);
  latest.current = commit;
  useEffect(() => {
    if (!editing) return;
    const press = (event: PointerEvent) => { if (event.target !== input.current) flushSync(() => latest.current()); };
    window.addEventListener("pointerdown", press, true);
    return () => window.removeEventListener("pointerdown", press, true);
  }, [editing, input]);
}
/** Save must include the value that is still being typed. */
const isSave = (event: KeyboardEvent) => (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s";

/**
 * A number that is applied by Enter or by leaving the field, and restored by Escape.
 * Arrow Up and Down change it by 1, with Shift by 10. `null` means the selected objects differ.
 */
export function NumberField({ label, value, onCommit, min, max, disabled, placeholder, unit, title, accessibleName }: {
  label: string; value: number | null; onCommit: (value: number) => void;
  min?: number; max?: number; disabled?: boolean; placeholder?: string; unit?: string; title?: string; accessibleName?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const apply = (raw: string | null) => {
    setDraft(null);
    if (raw === null || !raw.trim()) return;
    const number = Number(raw);
    if (!Number.isFinite(number)) return;
    const next = Math.max(min ?? -Infinity, Math.min(max ?? Infinity, number));
    if (next !== value) onCommit(next);
  };
  const editing = draft !== null;
  useCommitOnPress(editing, input, () => apply(draft));
  return <label className="ui-number" title={title}>
    <span>{label}</span>
    <input ref={input} type="number" step="any" aria-label={accessibleName ?? label} min={min} max={max} disabled={disabled} placeholder={value === null ? placeholder : undefined}
      value={draft ?? text(value)}
      onChange={event => setDraft(event.target.value)}
      onBlur={() => apply(draft)}
      onKeyDown={event => {
        if (event.key === "Enter") { event.preventDefault(); apply(draft); event.currentTarget.select(); }
        else if (event.key === "Escape" && editing) { event.stopPropagation(); setDraft(null); }
        else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
          event.preventDefault();
          const current = Number(draft ?? value ?? 0);
          const step = (event.key === "ArrowUp" ? 1 : -1) * (event.shiftKey ? 10 : 1);
          apply(text((Number.isFinite(current) ? current : 0) + step));
        }
        else if (editing && isSave(event)) flushSync(() => apply(draft));
      }} />
    {unit && <small aria-hidden="true">{unit}</small>}
  </label>;
}

/**
 * Text that is applied by Enter or by leaving the field, and restored by Escape.
 * With several lines, Enter starts a new line and Ctrl/Cmd+Enter applies.
 */
export function TextField({ value, onCommit, multiline = false, disabled, placeholder, accessibleName, maxLength, suggestions }: {
  value: string; onCommit: (value: string) => void; multiline?: boolean; disabled?: boolean; placeholder?: string; accessibleName?: string; maxLength?: number;
  suggestions?: readonly string[];
}) {
  const list = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const field = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const apply = () => {
    setDraft(null);
    if (draft !== null && draft !== value) onCommit(draft);
  };
  useCommitOnPress(draft !== null, field, apply);
  const shared = {
    ref: field, "aria-label": accessibleName, disabled, placeholder, value: draft ?? value,
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(event.target.value),
    onBlur: apply,
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key === "Enter" && !event.nativeEvent.isComposing && (!multiline || event.ctrlKey || event.metaKey)) { event.preventDefault(); apply(); }
      else if (event.key === "Escape" && draft !== null) { event.stopPropagation(); event.nativeEvent.stopImmediatePropagation(); setDraft(null); }
      else if (draft !== null && isSave(event)) flushSync(apply);
    },
  };
  if (multiline) return <textarea rows={3} maxLength={maxLength} {...shared} />;
  return <>
    <input maxLength={maxLength} list={suggestions && list} {...shared} />
    {suggestions && <datalist id={list}>{suggestions.map(option => <option key={option} value={option} />)}</datalist>}
  </>;
}

/** The browser's colour picker behind a swatch. */
export function ColorWell({ label, value, fallback = "#ffffff", disabled, onCommit }: {
  label: string; value: string | null; fallback?: string; disabled?: boolean; onCommit: (value: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef(onCommit);
  latest.current = onCommit;
  useEffect(() => {
    const swatch = input.current;
    if (!swatch) return;
    // React reports every movement in the picker; the browser's own change event comes once.
    const commit = () => { setDraft(null); rememberColor(swatch.value); latest.current(swatch.value); };
    swatch.addEventListener("change", commit);
    return () => swatch.removeEventListener("change", commit);
  }, []);
  return <input ref={input} type="color" aria-label={label} disabled={disabled} value={draft ?? value ?? fallback} data-empty={draft === null && !value || undefined}
    onChange={event => setDraft(event.target.value)} />;
}

/**
 * A colour swatch with its value; `null` means the selected objects differ. Without a value it says so instead of showing the fallback as if it were set.
 * `onChange` runs once, when the picker closes, so a choice is one step to undo. `resolve` gives the colour behind a reference.
 */
export function ColorField({ label, value, fallback, onChange, disabled, emptyText, mixedText, accessibleName, resolve }: {
  label: string; value: unknown; fallback: string; onChange: (value: string) => void;
  disabled?: boolean; emptyText: string; mixedText?: string; accessibleName?: string; resolve?: (value: string) => string | null;
}) {
  const set = isHex(value), behind = !set && typeof value === "string" ? resolve?.(value) : null;
  return <label className="ui-color">
    <span>{label}</span>
    <ColorWell label={accessibleName ?? label} value={set ? value : behind ?? null} fallback={fallback} disabled={disabled} onCommit={onChange} />
    <small aria-hidden="true">{set ? value.toUpperCase() : value === null ? mixedText ?? emptyText : emptyText}</small>
  </label>;
}
