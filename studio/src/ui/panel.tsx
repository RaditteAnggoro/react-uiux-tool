import { useEffect, useState, type KeyboardEvent, type ReactNode } from "react";
import { Icon } from "./icons";
import "./ui.css";

export const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
export const write = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* Preferences are best-effort. */ } };

/** A choice that survives a reload, limited to the values that still exist. */
export function useStoredChoice<T extends string>(key: string, values: readonly T[], initial: T) {
  const [value, setValue] = useState<T>(() => {
    const saved = read(key) as T | null;
    return saved && values.includes(saved) ? saved : initial;
  });
  useEffect(() => write(key, value), [key, value]);
  return [value, setValue] as const;
}

export const PANEL_MIN = 220;
export const PANEL_MAX = 420;
/** Below this width the left panel starts as icons; below `OVERLAY` a panel opens over the canvas. */
export const COMPACT_WIDTH = 1280;
export const OVERLAY_WIDTH = 1100;

/** Every editor shares one width per side. */
export function usePanelWidth(side: "left" | "right", initial: number) {
  const key = `uiux-panel-${side}`;
  const [width, setWidth] = useState(() => {
    const saved = Number(read(key));
    return saved >= PANEL_MIN && saved <= PANEL_MAX ? saved : initial;
  });
  const resize = (next: number) => setWidth(Math.round(Math.max(PANEL_MIN, Math.min(PANEL_MAX, next))));
  useEffect(() => write(key, String(width)), [key, width]);
  return [width, resize] as const;
}

export function PanelResizer({ side, label, width, onResize }: {
  side: "left" | "right"; label: string; width: number; onResize: (width: number) => void;
}) {
  const towards = side === "left" ? 1 : -1;
  return <div className={`ui-resizer ui-resizer-${side}`} role="separator" aria-orientation="vertical" aria-label={label}
    aria-valuemin={PANEL_MIN} aria-valuemax={PANEL_MAX} aria-valuenow={width} tabIndex={0}
    onKeyDown={event => {
      if (event.key === "ArrowLeft") onResize(width - 16 * towards);
      else if (event.key === "ArrowRight") onResize(width + 16 * towards);
      else return;
      event.preventDefault();
    }}
    onPointerDown={event => {
      event.preventDefault();
      const startX = event.clientX, handle = event.currentTarget;
      handle.setPointerCapture(event.pointerId);
      const move = (next: PointerEvent) => onResize(width + (next.clientX - startX) * towards);
      const stop = () => {
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("pointerup", stop);
        handle.removeEventListener("pointercancel", stop);
      };
      handle.addEventListener("pointermove", move);
      handle.addEventListener("pointerup", stop);
      handle.addEventListener("pointercancel", stop);
    }} />;
}

export interface PanelTab<T extends string> { id: T; label: string; icon: string }

/** Tabs of a side panel. Folded, they become a column of icons that opens the panel. */
export function PanelTabs<T extends string>({ label, tabs, value, onChange, folded = false }: {
  label: string; tabs: readonly PanelTab<T>[]; value: T; onChange: (value: T) => void; folded?: boolean;
}) {
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step || folded) return;
    event.preventDefault();
    const next = tabs[(tabs.findIndex(tab => tab.id === value) + step + tabs.length) % tabs.length]!;
    onChange(next.id);
    event.currentTarget.querySelector<HTMLElement>(`[data-tab="${next.id}"]`)?.focus();
  };
  return <div className={`ui-tabs ${folded ? "folded" : ""}`} role={folded ? "group" : "tablist"} aria-label={label} onKeyDown={move}>
    {tabs.map(tab => folded
      ? <button key={tab.id} type="button" aria-label={tab.label} title={tab.label} onClick={() => onChange(tab.id)}><Icon name={tab.icon} size={18} /></button>
      : <button key={tab.id} type="button" role="tab" data-tab={tab.id} aria-selected={tab.id === value}
          tabIndex={tab.id === value ? 0 : -1} onClick={() => onChange(tab.id)}>{tab.label}</button>)}
  </div>;
}

/** A titled part of a panel. It folds, and the choice is remembered under `id` for every editor. */
export function Section({ id, title, children, open: initial = true, actions }: {
  id: string; title: string; children: ReactNode; open?: boolean; actions?: ReactNode;
}) {
  const key = `uiux-section-${id}`;
  const [open, setOpen] = useState(() => { const saved = read(key); return saved === null ? initial : saved === "1"; });
  return <section className="ui-section" data-section={id}>
    <div className="ui-section-head">
      <h3><button type="button" aria-expanded={open} onClick={() => { write(key, open ? "0" : "1"); setOpen(!open); }}>
        <span className="ui-caret" aria-hidden="true" />{title}
      </button></h3>
      {actions}
    </div>
    {open && <div className="ui-section-body">{children}</div>}
  </section>;
}

/** A label with its control on one line. The label names the control. */
export function PropertyRow({ label, children }: { label: string; children: ReactNode }) {
  return <label className="ui-row"><span>{label}</span>{children}</label>;
}

/** A checkbox drawn as an icon button, so it stays a checkbox for the keyboard and for screen readers. */
export function IconCheck({ icon, label, checked, onChange, disabled }: {
  icon: string; label: string; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean;
}) {
  return <label className="ui-icon-check" title={label}>
    <input type="checkbox" aria-label={label} checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)} />
    <Icon name={icon} size={16} />
  </label>;
}

export function IconButton({ icon, label, onClick, disabled, pressed, title }: {
  icon: string; label: string; onClick: () => void; disabled?: boolean; pressed?: boolean; title?: string;
}) {
  return <button type="button" className="ui-icon-button" aria-label={label} title={title ?? label} aria-pressed={pressed}
    disabled={disabled} onClick={onClick}><Icon name={icon} size={16} /></button>;
}

/** Which side panels are open. Narrow windows start with less, and an overlay shows one panel at a time. */
export function usePanels() {
  const [left, setLeftOpen] = useState(() => window.innerWidth >= COMPACT_WIDTH);
  const [right, setRightOpen] = useState(() => window.innerWidth >= OVERLAY_WIDTH);
  useEffect(() => {
    const compact = window.matchMedia(`(max-width: ${COMPACT_WIDTH - 1}px)`);
    const overlay = window.matchMedia(`(max-width: ${OVERLAY_WIDTH - 1}px)`);
    const fold = () => setLeftOpen(!compact.matches);
    const cover = () => { setRightOpen(!overlay.matches); if (overlay.matches) setLeftOpen(false); };
    compact.addEventListener("change", fold);
    overlay.addEventListener("change", cover);
    return () => { compact.removeEventListener("change", fold); overlay.removeEventListener("change", cover); };
  }, []);
  const isOverlay = () => window.innerWidth < OVERLAY_WIDTH;
  const setLeft = (open: boolean) => { setLeftOpen(open); if (open && isOverlay()) setRightOpen(false); };
  const setRight = (open: boolean) => { setRightOpen(open); if (open && isOverlay()) setLeftOpen(false); };
  return {
    left, right, setLeft, setRight,
    /** Panels that cover the canvas step aside once their job is done. */
    revealCanvas: () => { if (window.innerWidth < COMPACT_WIDTH) setLeftOpen(false); if (isOverlay()) setRightOpen(false); },
    toggleAll: () => { const open = !(left || right); setLeftOpen(open); setRightOpen(open && !isOverlay()); },
  };
}
