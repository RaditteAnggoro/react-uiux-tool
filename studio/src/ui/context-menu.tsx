import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import "./ui.css";

export interface MenuItem { label: string; run: () => void; keys?: string; disabled?: boolean; danger?: boolean; reason?: string }
export type MenuEntry = MenuItem | "-";
export interface MenuState { x: number; y: number; entries: MenuEntry[] }

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
/** "Ctrl+Shift+G" as this computer writes it. */
export const keyText = (keys: string) => isMac
  ? keys.replace("Ctrl+", "⌘").replace("Shift+", "⇧").replace("Delete", "⌫") : keys;

/** macOS reports Ctrl+click as a right click, but here it adds to the selection like Shift+click. */
export const isSelectionClick = (event: { ctrlKey: boolean }) => isMac && event.ctrlKey;

/** The right-click menu of every canvas and layer list. It closes on Escape, on a press outside, and after a choice. */
export function ContextMenu({ menu, label, onClose }: { menu: MenuState; label: string; onClose: () => void }) {
  const list = useRef<HTMLDivElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const [place, setPlace] = useState({ left: menu.x, top: menu.y });
  const close = useRef(onClose);
  close.current = onClose;
  useLayoutEffect(() => {
    returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => { if (returnTo.current?.isConnected) returnTo.current.focus({ preventScroll: true }); };
  }, []);
  useLayoutEffect(() => {
    const box = list.current!.getBoundingClientRect();
    setPlace({
      left: Math.max(4, Math.min(menu.x, window.innerWidth - box.width - 4)),
      top: Math.max(4, Math.min(menu.y, window.innerHeight - box.height - 4)),
    });
    list.current!.querySelector<HTMLElement>("[role=menuitem]:not([aria-disabled=true])")?.focus({ preventScroll: true });
  }, [menu]);
  useEffect(() => {
    const press = (event: PointerEvent) => { if (!list.current?.contains(event.target as Node)) close.current(); };
    const leave = () => close.current();
    window.addEventListener("pointerdown", press, true);
    window.addEventListener("blur", leave);
    window.addEventListener("resize", leave);
    return () => {
      window.removeEventListener("pointerdown", press, true);
      window.removeEventListener("blur", leave);
      window.removeEventListener("resize", leave);
    };
  }, []);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // The canvas behind the menu must not react to the same key.
    event.stopPropagation();
    event.nativeEvent.stopImmediatePropagation();
    if (event.key === "Escape" || event.key === "Tab") { event.preventDefault(); onClose(); return; }
    const items = [...list.current!.querySelectorAll<HTMLElement>("[role=menuitem]")];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    items[(next + items.length) % items.length]?.focus();
  };
  return createPortal(<div ref={list} className="ui-menu" role="menu" aria-label={label} style={place}
    onKeyDown={onKeyDown} onContextMenu={(event) => event.preventDefault()}>
    {menu.entries.map((entry, index) => entry === "-" ? <hr key={index} /> :
      <button key={index} type="button" role="menuitem" tabIndex={-1} className={entry.danger ? "danger" : undefined}
        aria-disabled={entry.disabled || undefined} title={entry.disabled ? entry.reason : undefined}
        aria-keyshortcuts={entry.keys?.replace("Ctrl", isMac ? "Meta" : "Control")}
        onClick={() => { if (entry.disabled) return; onClose(); entry.run(); }}>
        <span>{entry.label}</span>{entry.keys && <kbd>{keyText(entry.keys)}</kbd>}
      </button>)}
  </div>, document.body);
}
