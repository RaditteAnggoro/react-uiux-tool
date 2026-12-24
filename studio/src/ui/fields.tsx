import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import "./ui.css";

const text = (value: number | null) => value === null ? "" : String(Math.round(value * 1000) / 1000);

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
  const latest = useRef(() => {});
  latest.current = () => apply(draft);
  const editing = draft !== null;
  useEffect(() => {
    if (!editing) return;
    // The canvas reacts to the press itself, before this field would lose focus.
    const press = (event: PointerEvent) => { if (event.target !== input.current) flushSync(() => latest.current()); };
    window.addEventListener("pointerdown", press, true);
    return () => window.removeEventListener("pointerdown", press, true);
  }, [editing]);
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
        // Save must include the number that is still being typed.
        else if (editing && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") flushSync(() => apply(draft));
      }} />
    {unit && <small aria-hidden="true">{unit}</small>}
  </label>;
}

const HEX = /^#[0-9a-f]{6}$/i;

/**
 * Text that is applied by Enter or by leaving the field, and restored by Escape.
 * With several lines, Enter starts a new line and Ctrl/Cmd+Enter applies.
 */
export function TextField({ value, onCommit, multiline = false, disabled, placeholder, accessibleName }: {
  value: string; onCommit: (value: string) => void; multiline?: boolean; disabled?: boolean; placeholder?: string; accessibleName?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const apply = () => {
    setDraft(null);
    if (draft !== null && draft !== value) onCommit(draft);
  };
  const shared = {
    "aria-label": accessibleName, disabled, placeholder, value: draft ?? value,
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(event.target.value),
    onBlur: apply,
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key === "Enter" && !event.nativeEvent.isComposing && (!multiline || event.ctrlKey || event.metaKey)) { event.preventDefault(); apply(); }
      else if (event.key === "Escape" && draft !== null) { event.stopPropagation(); event.nativeEvent.stopImmediatePropagation(); setDraft(null); }
    },
  };
  return multiline ? <textarea rows={3} {...shared} /> : <input {...shared} />;
}

/**
 * A colour swatch with its value; `null` means the selected objects differ. Without a value it says so instead of showing the fallback as if it were set.
 * `onChange` follows the picker; with `commitOnClose` it runs once, when the picker closes.
 */
export function ColorField({ label, value, fallback, onChange, disabled, emptyText, mixedText, accessibleName, commitOnClose = false }: {
  label: string; value: unknown; fallback: string; onChange: (value: string) => void;
  disabled?: boolean; emptyText: string; mixedText?: string; accessibleName?: string; commitOnClose?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef(onChange);
  latest.current = onChange;
  useEffect(() => {
    const swatch = input.current;
    if (!commitOnClose || !swatch) return;
    // React reports every movement in the picker; the browser's own change event comes once.
    const commit = () => { setDraft(null); latest.current(swatch.value); };
    swatch.addEventListener("change", commit);
    return () => swatch.removeEventListener("change", commit);
  }, [commitOnClose]);
  const shown = draft ?? value;
  const set = typeof shown === "string" && HEX.test(shown);
  return <label className="ui-color">
    <span>{label}</span>
    <input ref={input} type="color" aria-label={accessibleName ?? label} disabled={disabled} value={set ? shown : fallback} data-empty={!set || undefined}
      onChange={event => commitOnClose ? setDraft(event.target.value) : onChange(event.target.value)} />
    <small aria-hidden="true">{set ? shown.toUpperCase() : shown === null ? mixedText ?? emptyText : emptyText}</small>
  </label>;
}
