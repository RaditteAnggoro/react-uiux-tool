import { WrapSelect } from "../../ui/wrap";
import { outlineUrl, wrapChoice, wrapStyles, type Styles } from "./wrap-styles";
import { useState, type ReactNode } from "react";
import type { JsxElement } from "../../../../src/engine/types";
import type { Key } from "../../i18n";
import { ArrangeControls, type AlignTo, type ArrangeAction } from "../../ui/arrange";
import { ColorField } from "../../ui/fields";
import { IconButton, PropertyRow, Section } from "../../ui/panel";

type StyleValue = string | number;
type Tr = (key: Key) => string;
export const STYLE_PRESETS = ["heading", "body", "muted", "accent", "card", "danger"] as const;

const DISPLAY = ["block", "inline", "inline-block", "flex", "inline-flex", "grid", "inline-grid", "none"];
const DIRECTION = ["row", "row-reverse", "column", "column-reverse"];
const ALIGN_ITEMS = ["stretch", "flex-start", "center", "flex-end", "baseline"];
const JUSTIFY = ["flex-start", "center", "flex-end", "space-between", "space-around", "space-evenly"];
const WRAP = ["normal", "nowrap", "pre", "pre-wrap", "pre-line"];
const WEIGHTS = ["300", "400", "500", "600", "700", "800"];
const cssName = (name: string) => name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);
const NUMBER = /^-?\d*\.?\d+$/;

/** The inline value every element shares: `undefined` when none sets it, `null` when they differ. */
export function sharedStyle(elements: JsxElement[], pending: Record<string, unknown>, name: string): { value: StyleValue | null | undefined; locked: boolean } {
  if (name in pending) return { value: pending[name] as StyleValue, locked: false };
  const props = elements.map(element => element.props.find(prop => prop.name === `style.${name}`));
  const values = props.map(prop => prop ? (prop.value ?? prop.expression ?? "") as StyleValue : undefined);
  return { value: values.every(value => value === values[0]) ? values[0] : null, locked: props.some(prop => prop && !prop.editable) };
}

const WRAP_STYLES = ["float", "clear", "shapeOutside", "shapeMargin", "position", "zIndex", "display", "verticalAlign"];

/** A CSS length or number. A plain number means pixels, or no unit where CSS has none. */
function CssField({ label, name, title, value, disabled, unitless = false, placeholder, onCommit, onInvalid }: {
  label: string; name: string; title: string; value: StyleValue | null | undefined; disabled: boolean; unitless?: boolean; placeholder: string;
  onCommit: (name: string, value: StyleValue) => void; onInvalid: (value: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const text = value === undefined || value === null ? "" : String(value);
  const commit = (raw: string) => {
    setDraft(null);
    const next = raw.trim();
    if (!next || next === text) return;
    if (NUMBER.test(next)) onCommit(name, typeof value === "string" && /\dpx$/.test(value) ? `${next}px` : Number(next));
    else if (CSS.supports(cssName(name), next)) onCommit(name, next);
    else onInvalid(next);
  };
  const apply = () => { if (draft !== null) commit(draft); };
  return <label className="ui-number" title={title}>
    <span>{label}</span>
    <input aria-label={title} disabled={disabled} placeholder={placeholder} value={draft ?? text}
      onChange={event => setDraft(event.target.value)} onBlur={apply}
      onKeyDown={event => {
        if (event.key === "Enter") { event.preventDefault(); apply(); event.currentTarget.select(); }
        else if (event.key === "Escape" && draft !== null) { event.stopPropagation(); event.nativeEvent.stopImmediatePropagation(); setDraft(null); }
        else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
          const parts = /^(-?\d*\.?\d+)([a-z%]*)$/i.exec((draft ?? text).trim());
          event.preventDefault();
          if (!parts) return;
          const step = (event.key === "ArrowUp" ? 1 : -1) * (event.shiftKey ? 10 : 1) * (unitless ? 0.1 : 1);
          commit(`${Math.round((Number(parts[1]) + step) * 1000) / 1000}${parts[2]}`);
        }
      }} />
    {!unitless && NUMBER.test(draft ?? text) && <small aria-hidden="true">px</small>}
  </label>;
}

/** The visual style of the selected elements. Every change goes to the draft as an inline style. */
export default function DesignControls({ elements, pending, resolve, disabled, busy, tr, content, place, alignTo, onAlignTo, onStyle, onStyles, onPreset, onNudge, onArrange, onInvalid }: {
  elements: JsxElement[];
  /** Values already sent but not yet part of the source report. */
  pending: Record<string, unknown>;
  /** The colour behind a reference such as `var(--brand)`. */
  resolve: (value: string) => string | null;
  disabled: boolean;
  busy: boolean;
  tr: Tr;
  content: ReactNode;
  onStyle: (name: string, value: StyleValue) => void;
  /** Several styles as one change. */
  onStyles: (styles: Styles) => void;
  /** The page decides where the object goes, so text cannot go around it. */
  place: "" | "container" | "positioned";
  onPreset: (preset: string) => void;
  onNudge: (direction: string) => void;
  alignTo: AlignTo;
  onAlignTo: (value: AlignTo) => void;
  onArrange: (action: ArrangeAction) => void;
  onInvalid: (value: string) => void;
}) {
  const read = (name: string) => sharedStyle(elements, pending, name);
  const off = (name: string) => disabled || read(name).locked;
  const note = (name: string) => read(name).locked ? tr("codeOwned") : undefined;
  const empty = (name: string) => read(name).value === null ? tr("mixed") : tr("fromCss");
  const css = (name: string, label: Key, options: { short?: string; unitless?: boolean } = {}) => <CssField key={name} name={name}
    label={options.short ?? tr(label)} title={note(name) ? `${tr(label)} · ${note(name)}` : tr(label)} unitless={options.unitless}
    value={read(name).value} placeholder={options.short && read(name).value === undefined ? "–" : empty(name)} disabled={off(name)} onCommit={onStyle} onInvalid={onInvalid} />;
  const color = (name: string, label: Key, fallback: string) => {
    const { value } = read(name);
    return <ColorField label={tr(label)} value={value} fallback={fallback} disabled={off(name)} resolve={resolve}
      emptyText={typeof value === "string" ? value : tr("fromCss")} mixedText={tr("mixed")} onChange={next => onStyle(name, next)} />;
  };
  const choice = (name: string, label: Key, values: readonly string[], onChange = (value: string) => onStyle(name, value)) => {
    const { value } = read(name);
    const current = value === undefined || value === null ? "" : String(value);
    return <PropertyRow label={tr(label)}>
      <select value={current} disabled={off(name)} title={note(name)} onChange={event => { if (event.target.value) onChange(event.target.value); }}>
        {!values.includes(current) && <option value={current}>{current || empty(name)}</option>}
        {values.map(option => <option key={option} value={option}>{option}</option>)}
      </select>
    </PropertyRow>;
  };
  const bold = Number(read("fontWeight").value) >= 600 || read("fontWeight").value === "bold";
  const italic = read("fontStyle").value === "italic";
  const lines = String(read("textDecorationLine").value ?? "").split(" ");
  const toggleLine = (line: string) => onStyle("textDecorationLine",
    ["underline", "line-through"].filter(item => (item === line) !== lines.includes(item)).join(" ") || "none");
  const glyph = (label: Key, name: string, text: string, active: boolean, style: React.CSSProperties, onClick: () => void) =>
    <button type="button" className="ui-icon-button" aria-label={tr(label)} title={note(name) ?? tr(label)} aria-pressed={active} disabled={off(name)} onClick={onClick}>
      <span style={style}>{text}</span>
    </button>;
  const wrap = wrapChoice(name => read(name).value);
  const src = elements.length === 1 && elements[0]!.tag === "img" ? elements[0]!.props.find(prop => prop.name === "src" && prop.kind === "string")?.value : undefined;
  const outline = outlineUrl(src);
  const placeReason = place ? tr(place === "positioned" ? "wrapPositioned" : "wrapFlexParent") : "";
  const display = String(read("display").value ?? "");
  const spaced = /flex|grid/.test(display) || read("gap").value !== undefined;

  // One object lines up with its container, which is needed less often than its text and colours.
  const arrange = <ArrangeControls word={tr} count={elements.length} apart={false} fixed={busy || disabled} pageHeight alignTo={alignTo} onAlignTo={onAlignTo} onArrange={onArrange} />;

  return <>
    <Section id="transform" title={tr("transform")}>
      {elements.length > 1 && arrange}
      <div className="ui-grid">
        {css("marginLeft", "marginLeft", { short: "X" })}
        {css("marginTop", "marginTop", { short: "Y" })}
        {css("width", "width", { short: "W" })}
        {css("height", "height", { short: "H" })}
      </div>
      <div className="ui-row"><span>{tr("finePosition")}</span>
        <div className="ui-buttons" role="group" aria-label={tr("finePosition")}>
          {([["ArrowLeft", "nudgeLeft", "left"], ["ArrowRight", "nudgeRight", "right"], ["ArrowUp", "nudgeUp", "up"], ["ArrowDown", "nudgeDown", "down"]] as const).map(([direction, label, icon]) =>
            <IconButton key={direction} icon={`nudge-${icon}`} label={tr(label)} title={`${tr(label)} · ${tr("finePositionHint")}`} disabled={busy || disabled} onClick={() => onNudge(direction)} />)}
        </div>
      </div>
    </Section>

    {content}

    <Section id="text" title={tr("textSection")}>
      <PropertyRow label={tr("stylePreset")}>
        <select value="" disabled={disabled} onChange={event => onPreset(event.target.value)}>
          <option value="">{tr("chooseStyle")}</option>
          {STYLE_PRESETS.map(preset => <option key={preset} value={preset}>{tr(`preset_${preset}`)}</option>)}
        </select>
      </PropertyRow>
      <div className="ui-fields">
        {css("fontSize", "fontSize")}
        {css("fontFamily", "fontFamily", { unitless: true })}
      </div>
      {choice("fontWeight", "fontWeight", WEIGHTS, value => onStyle("fontWeight", Number(value)))}
      {color("color", "textColor", "#111827")}
      <div className="ui-buttons" role="group" aria-label={tr("textSection")}>
        {glyph("bold", "fontWeight", "B", bold, { fontWeight: 700 }, () => onStyle("fontWeight", bold ? 400 : 700))}
        {glyph("italic", "fontStyle", "I", italic, { fontStyle: "italic" }, () => onStyle("fontStyle", italic ? "normal" : "italic"))}
        {glyph("underline", "textDecorationLine", "U", lines.includes("underline"), { textDecoration: "underline" }, () => toggleLine("underline"))}
        {glyph("strike", "textDecorationLine", "S", lines.includes("line-through"), { textDecoration: "line-through" }, () => toggleLine("line-through"))}
        <span className="gap" />
        {([["left", "textLeft"], ["center", "textCenter"], ["right", "textRight"], ["justify", "textJustify"]] as const).map(([value, label]) =>
          <IconButton key={value} icon={`text-${value}`} label={tr(label)} title={note("textAlign")} pressed={read("textAlign").value === value} disabled={off("textAlign")} onClick={() => onStyle("textAlign", value)} />)}
      </div>
      <div className="ui-fields">
        {css("lineHeight", "lineHeight", { unitless: true })}
        {css("letterSpacing", "letterSpacing")}
      </div>
    </Section>

    <Section id="appearance" title={tr("appearance")}>
      {color("backgroundColor", "backgroundColor", "#ffffff")}
      {color("borderColor", "borderColor", "#cbd5e1")}
      {choice("borderStyle", "borderStyle", ["none", "solid", "dashed", "dotted"])}
      <div className="ui-fields">
        {css("borderWidth", "borderWidth")}
        {css("borderRadius", "borderRadius")}
        {css("opacity", "opacity", { unitless: true })}
      </div>
    </Section>

    <Section id="wrap" title={tr("wrapSection")}>
      <WrapSelect word={tr} value={wrap} mixed={tr("mixed")} disabled={busy || disabled || WRAP_STYLES.some(name => read(name).locked)}
        reasons={{ through: tr("wrapThroughReason"), ...(outline ? {} : { tight: tr("wrapTightReason") }), ...(place ? { square: placeReason, topBottom: placeReason, tight: placeReason, inline: placeReason } : {}) }}
        onChange={next => onStyles(wrapStyles(next, name => read(name).value, outline, place === "positioned"))} />
      {(wrap === "square" || wrap === "tight") && <>
        <PropertyRow label={tr("wrapFloat")}>
          <select value={String(read("float").value)} disabled={busy || off("float")} onChange={event => onStyle("float", event.target.value)}>
            <option value="left">{tr("textLeft")}</option><option value="right">{tr("textRight")}</option>
          </select>
        </PropertyRow>
        {wrap === "tight" && <div className="ui-fields">{css("shapeOutside", "wrapOutline", { unitless: true })}{css("shapeMargin", "wrapGap")}</div>}
      </>}
      {wrap === "behind" && <p className="ui-hint">{tr("wrapBehindHint")}</p>}
    </Section>

    <Section id="layout" title={tr("layoutSection")}>
      {elements.length === 1 && arrange}
      {choice("display", "display", DISPLAY)}
      {display.includes("flex") && <>
        {choice("flexDirection", "flexDirection", DIRECTION)}
        {choice("alignItems", "alignItems", ALIGN_ITEMS)}
        {choice("justifyContent", "justifyContent", JUSTIFY)}
      </>}
      <div className="ui-fields">
        {spaced && css("gap", "gap")}
        {css("padding", "padding")}
        {css("marginRight", "marginRight")}
        {css("marginBottom", "marginBottom")}
      </div>
      {choice("whiteSpace", "wrapText", WRAP)}
    </Section>
  </>;
}
