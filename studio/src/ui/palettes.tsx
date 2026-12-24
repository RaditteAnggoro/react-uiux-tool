import { useEffect, useState, type ReactNode } from "react";
import { canPickColor, cssHex, fromRgb, hexColor, pickColor, rememberColor, toRgb, useRecentColors, type ColorTarget, type Swatch } from "./colors";
import { ColorWell, NumberField, TextField } from "./fields";
import { Icon } from "./icons";
import { IconButton, read, write } from "./panel";
import type { CanvasWord } from "./canvas-text";

type Word = (key: CanvasWord) => string;

export type Tool = "select" | "text" | "rect" | "line" | "image" | "hand";
const TOOLS: Record<Tool, readonly [icon: string, word: CanvasWord]> = {
  select: ["cursor", "toolSelect"], text: ["text", "toolText"], rect: ["box", "toolBox"],
  line: ["line", "toolLine"], image: ["assets", "toolImage"], hand: ["hand", "toolHand"],
};

/** Escape goes back to selecting. */
export function useToolEscape(tool: Tool, onChange: (tool: Tool) => void) {
  useEffect(() => {
    if (tool === "select") return;
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") onChange("select"); };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [tool, onChange]);
}

/** The tools beside the canvas. The eyedropper acts at once, so it is a button and not a mode. */
export function ToolStrip({ word, tools, value, onChange, onColor }: {
  word: Word; tools: readonly Tool[]; value: Tool; onChange: (tool: Tool) => void; onColor: (color: string) => void;
}) {
  return <div className="ui-tools" role="toolbar" aria-orientation="vertical" aria-label={word("tools")}>
    {tools.map((tool) => <IconButton key={tool} icon={TOOLS[tool][0]} label={word(TOOLS[tool][1])} pressed={tool === value} onClick={() => onChange(tool)} />)}
    {canPickColor() && <IconButton icon="eyedropper" label={word("toolPick")} onClick={() => void pickColor().then((color) => { if (color) onColor(color); })} />}
  </div>;
}

export interface Palette { id: string; label: string; content: ReactNode }
const OPEN = "uiux-palette", ORDER = "uiux-palette-order";

/** Palettes at the bottom of the right panel. One is open at a time; the choice and the order are remembered. */
export function PaletteDock({ word, palettes }: { word: Word; palettes: readonly Palette[] }) {
  const [open, setOpen] = useState(() => read(OPEN) ?? "");
  const [order, setOrder] = useState(() => (read(ORDER) ?? "").split(",").filter(Boolean));
  const [dragged, setDragged] = useState("");
  const rank = (id: string) => { const at = order.indexOf(id); return at < 0 ? order.length : at; };
  const sorted = [...palettes].sort((a, b) => rank(a.id) - rank(b.id));
  const move = (id: string, to: number) => {
    const ids = sorted.map((palette) => palette.id).filter((item) => item !== id);
    if (to < 0 || to > ids.length) return;
    ids.splice(to, 0, id);
    // Palettes of the other editors keep their place at the end.
    const next = [...ids, ...order.filter((item) => !ids.includes(item))];
    setOrder(next);
    write(ORDER, next.join(","));
  };
  const current = sorted.find((palette) => palette.id === open);
  return <section className="ui-dock" aria-label={word("palettes")}>
    <div className="ui-dock-tabs">
      {sorted.map((palette, index) => <button key={palette.id} type="button" data-palette={palette.id} aria-expanded={palette === current}
        title={`${palette.label} · ${word("paletteMove")}`} draggable
        onDragStart={(event) => { event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("application/x-uiux-palette", palette.id); setDragged(palette.id); }}
        onDragEnd={() => setDragged("")}
        onDragOver={(event) => { if (dragged) event.preventDefault(); }}
        onDrop={(event) => { if (!dragged) return; event.preventDefault(); move(dragged, index); setDragged(""); }}
        onKeyDown={(event) => {
          if (!event.altKey || event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          event.stopPropagation();
          move(palette.id, index + (event.key === "ArrowLeft" ? -1 : 1));
        }}
        onClick={() => { const next = palette === current ? "" : palette.id; setOpen(next); write(OPEN, next); }}>
        {palette.label}<span className="ui-caret" aria-hidden="true" />
      </button>)}
    </div>
    {current && <div className="ui-dock-body" role="group" aria-label={current.label}>{current.content}</div>}
  </section>;
}

const TARGETS: Record<ColorTarget["id"], CanvasWord> = { text: "colorText", fill: "colorFill", border: "colorBorder" };

function Swatches({ label, swatches, current, disabled, onPick }: {
  label: string; swatches: readonly Swatch[]; current: unknown; disabled: boolean; onPick: (value: string) => void;
}) {
  return <div className="ui-swatches" role="group" aria-label={label}>
    {swatches.map((swatch) => <button key={swatch.name} type="button" className="ui-swatch" disabled={disabled}
      aria-label={swatch.name} title={swatch.name === swatch.value ? swatch.name : `${swatch.name} · ${swatch.color}`}
      aria-pressed={typeof current === "string" && current.toLowerCase() === swatch.value.toLowerCase()}
      style={{ backgroundColor: swatch.color }} onClick={() => onPick(swatch.value)} />)}
  </div>;
}

/** What the colour palettes act on: the chosen part of the selection, or the first one it has. */
export function useColorTarget(targets: readonly ColorTarget[]) {
  const [chosen, setChosen] = useState<ColorTarget["id"]>("text");
  return [targets.find((target) => target.id === chosen) ?? targets[0] ?? null, setChosen] as const;
}

/**
 * The Color and Swatches palettes. Each choice calls `onColor` once, for the whole selection.
 * `resolve` turns a reference in the source into the colour it stands for.
 */
export function colorPalettes({ word, targets, target, onTarget, onColor, swatches, swatchHint, resolve = (value) => value, opacity, onAddSwatch }: {
  word: Word;
  targets: readonly ColorTarget[];
  target: ColorTarget | null;
  onTarget: (id: ColorTarget["id"]) => void;
  onColor: (value: string) => void;
  swatches: readonly Swatch[];
  swatchHint: string;
  resolve?: (value: string) => string;
  opacity?: { value: number | null; disabled: boolean; onChange: (value: number) => void };
  /** Keeps the current colour with the document. */
  onAddSwatch?: (color: string) => void;
}): Palette[] {
  const value = target?.value;
  const hex = typeof value === "string" ? cssHex(resolve(value)) : null;
  const disabled = !target || !!target.disabled;
  const apply = (next: string) => { rememberColor(next); onColor(next); };
  const choose = <div className="ui-segments" role="radiogroup" aria-label={word("colorFor")}>
    {targets.map((item) => <button key={item.id} type="button" role="radio" aria-checked={item === target} onClick={() => onTarget(item.id)}>
      <span className="ui-dot" style={{ backgroundColor: typeof item.value === "string" ? resolve(item.value) : undefined }} aria-hidden="true" />{word(TARGETS[item.id])}
    </button>)}
  </div>;
  const none = <p className="ui-hint">{word("colorSelect")}</p>;
  return [
    { id: "color", label: word("paletteColor"), content: !target ? none : <ColorMixer key={target.id} {...{ word, choose, value, hex, disabled, apply, opacity }} /> },
    { id: "swatches", label: word("paletteSwatches"), content: <>
      {target ? choose : none}
      {swatches.length ? <Swatches label={word("paletteSwatches")} swatches={swatches} current={value} disabled={disabled} onPick={onColor} /> : null}
      <p className="ui-hint">{swatches.length ? swatchHint : word("swatchesNone")}</p>
      {onAddSwatch && <button type="button" className="ui-button" disabled={!hex || swatches.some((swatch) => swatch.value.toLowerCase() === hex)}
        onClick={() => { if (hex) onAddSwatch(hex); }}><Icon name="add" size={14} />{word("swatchAdd")}</button>}
    </> },
  ];
}

function ColorMixer({ word, choose, value, hex, disabled, apply, opacity }: {
  word: Word; choose: ReactNode; value: unknown; hex: string | null; disabled: boolean; apply: (value: string) => void;
  opacity?: { value: number | null; disabled: boolean; onChange: (value: number) => void };
}) {
  const recent = useRecentColors();
  const [invalid, setInvalid] = useState(false);
  const rgb = hex ? toRgb(hex) : null;
  return <>
    {choose}
    <div className="ui-mixer">
      <ColorWell label={word("paletteColor")} value={hex} disabled={disabled} onCommit={apply} />
      <label className="ui-hex"><span>HEX</span>
        <TextField accessibleName="HEX" disabled={disabled} value={hex?.toUpperCase() ?? ""} placeholder={value === null ? word("colorMixed") : typeof value === "string" ? value : "–"}
          onCommit={(text) => { const next = hexColor(text); setInvalid(!next); if (next) apply(next); }} />
      </label>
      {canPickColor() && <IconButton icon="eyedropper" label={word("toolPick")} disabled={disabled} onClick={() => void pickColor().then((color) => { if (color) apply(color); })} />}
    </div>
    {invalid && <p className="ui-hint" role="alert">{word("hexInvalid")}</p>}
    <div className="ui-rgb">
      {(["R", "G", "B"] as const).map((label, index) => <NumberField key={label} label={label} min={0} max={255} disabled={disabled} value={rgb?.[index] ?? null}
        onCommit={(part) => apply(fromRgb((rgb ?? [0, 0, 0]).map((old, at) => at === index ? part : old)))} />)}
    </div>
    {opacity && <NumberField label={word("colorOpacity")} unit="%" min={0} max={100} value={opacity.value === null ? null : opacity.value * 100} placeholder={word("colorMixed")}
      disabled={opacity.disabled} onCommit={(percent) => opacity.onChange(Math.round(percent) / 100)} />}
    {recent.length > 0 && <Swatches label={word("colorRecent")} swatches={recent.map((color) => ({ name: color.toUpperCase(), value: color, color }))} current={value} disabled={disabled} onPick={apply} />}
  </>;
}
