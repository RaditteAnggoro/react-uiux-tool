import { WrapSelect } from "../../ui/wrap";
import { useRef, type RefObject } from "react";
import type { YrfObjectRef } from "../../../../src/reports/formats/yrf/inspect";
import { hasYrfScriptField, isYrfLocalField } from "../../../../src/reports/formats/yrf/capabilities";
import type { YrfText } from "./YrfInspector";
import { Icon } from "../../ui/icons";
import { ArrangeControls, type AlignTo, type ArrangeAction } from "../../ui/arrange";
import { ColorField, NumberField } from "../../ui/fields";
import { IconButton, PropertyRow, Section } from "../../ui/panel";

type Box = { x: number; y: number; width: number; height: number };
type Scalar = string | number | boolean;

const ICONS: Record<string, string> = {
  label: "text", textbox: "text-input", image: "assets", line: "line", shape: "box", table: "table", rtf: "paragraph", subReport: "file",
};
export const yrfIcon = (object: YrfObjectRef) => object.barcodeKind ? "barcode" : ICONS[object.kind] ?? "box";
export const yrfCaption = (object: YrfObjectRef) =>
  [object.caption, object.dataField, object.localPreviewText, object.name].find(value => value?.trim())?.trim().replace(/\s+/g, " ").slice(0, 60) ?? object.kind;

const STYLES = {
  heading: { "font-weight": "bold", "font-size": "14pt" },
  body: { "font-weight": "normal", "font-size": "9pt" },
  muted: { color: "#6b7280" },
  danger: { color: "#b91c1c" },
} as const;

export default function YrfProperties({ tr, objects, primary, boxes, styles, caption, dataField, captionRef, scalars, busy, apart, alignTo, onAlignTo, onBox, onArrange, onCaption, onDataField, onFinish, onStyle, onScalar, onImage, onOpenLinked, onRemove, layer, onLayer }: {
  tr: YrfText;
  objects: YrfObjectRef[];
  primary: YrfObjectRef;
  boxes: Box[];
  styles: Array<Record<string, string>>;
  caption: string;
  dataField: string;
  captionRef: RefObject<HTMLTextAreaElement | null>;
  scalars: Array<[string, Scalar]>;
  busy: boolean;
  /** The selection lies in more than one band. */
  apart: boolean;
  alignTo: AlignTo;
  onAlignTo: (value: AlignTo) => void;
  onBox: (change: (box: Box) => Partial<Box>) => void;
  onArrange: (action: ArrangeAction) => void;
  onCaption: (value: string) => void;
  onDataField: (value: string) => void;
  onFinish: () => void;
  onStyle: (updates: Record<string, string | null>) => void;
  onScalar: (key: string, value: Scalar) => void;
  onImage: (file: File | undefined) => void;
  onOpenLinked: () => void;
  onRemove: () => void;
  /** Drawn after or before every object that it touches. */
  layer: "front" | "behind" | null;
  onLayer: (position: "front" | "back") => void;
}) {
  const image = useRef<HTMLInputElement>(null);
  const many = objects.length > 1;
  const mixed = tr.mixed;
  const fixed = objects.every(object => !object.editableGeometry);
  const styled = objects.every(object => object.supported && !object.hasScript);
  const removable = styled;
  const common = <T,>(values: T[]): T | null => values.every(value => value === values[0]) ? values[0]! : null;
  const style = (key: string) => common(styles.map(item => item[key]));
  const all = (key: string, value: string) => styles.every(item => item[key] === value);
  const toggle = (label: string, glyph: string, key: string, value: string, off: string, look: React.CSSProperties) => {
    const active = all(key, value);
    return <button type="button" className="ui-icon-button" aria-label={label} title={label} aria-pressed={active} disabled={!styled}
      onClick={() => onStyle({ [key]: active ? off : value })}><span style={look}>{glyph}</span></button>;
  };
  const x = Math.min(...boxes.map(box => box.x)), y = Math.min(...boxes.map(box => box.y));
  const align = common(styles.map(item => item["text-align"] ?? "left"));
  const color = (label: string, key: string, fallback: string) =>
    <ColorField label={label} value={style(key)} fallback={fallback} disabled={!styled} emptyText={tr.notSet} mixedText={mixed} onChange={value => onStyle({ [key]: value })} />;
  const locked = [
    ...(!primary.supported && !primary.hasScript ? [`${tr.unsupported} · ${primary.kind}`] : []),
    ...(!primary.editableGeometry ? [tr.noGeometry] : []),
    ...(primary.hasScript ? [tr.scriptProtected] : []),
  ];

  return <>
    <div className="ui-object-head">
      <Icon name={many ? "layers" : yrfIcon(primary)} size={16} />
      <span className="ui-object-name" title={many ? undefined : `${primary.kind} · ${primary.name}`}>
        {many ? tr.multiSelected.replace("{count}", String(objects.length)) : <>{yrfCaption(primary)}<small>{primary.kind}</small></>}
      </span>
      <IconButton icon="trash" label={tr.removeObject} disabled={!removable} onClick={onRemove}
        title={objects.some(object => object.hasScript) ? tr.scriptProtected : !styled ? tr.unsupported : tr.removeObject} />
      {!many && locked.map(reason => <p className="ui-hint yrf-locked" key={reason}><Icon name="lock" size={14} /> {reason}</p>)}
    </div>

    <Section id="transform" title={tr.transform}>
      <ArrangeControls word={key => tr[key]} count={objects.length} apart={apart} fixed={fixed} alignTo={alignTo} onAlignTo={onAlignTo} onArrange={onArrange} />
      <div className="ui-grid">
        <NumberField label="X" title={tr.positionX} value={x} disabled={fixed} onCommit={value => onBox(box => ({ x: box.x + value - x }))} />
        <NumberField label="Y" title={tr.positionY} value={y} disabled={fixed} onCommit={value => onBox(box => ({ y: box.y + value - y }))} />
        <NumberField label={tr.widthShort} title={tr.width} min={0} value={common(boxes.map(box => box.width))} placeholder={mixed} disabled={fixed} onCommit={width => onBox(() => ({ width }))} />
        <NumberField label={tr.heightShort} title={tr.height} min={0} value={common(boxes.map(box => box.height))} placeholder={mixed} disabled={fixed} onCommit={height => onBox(() => ({ height }))} />
      </div>
      <p className="ui-hint">{tr.geometry}</p>
    </Section>

    {!many && (primary.editableCaption || primary.dataField !== null || primary.kind === "image" || primary.kind === "subReport") && <Section id="content" title={tr.contentAndData}>
      {primary.editableCaption && <label className="ui-stack"><span>{tr.caption}</span>
        <textarea ref={captionRef} rows={3} value={caption} disabled={!primary.supported} onChange={event => onCaption(event.target.value)} onBlur={onFinish} /></label>}
      {primary.dataField !== null && <PropertyRow label={tr.dataField}>
        <input value={dataField} disabled={!primary.supported} onChange={event => onDataField(event.target.value)} onBlur={onFinish} /></PropertyRow>}
      {primary.kind === "image" && <>
        <input ref={image} aria-label={tr.importImage} type="file" accept="image/png,image/jpeg,image/webp" hidden
          onChange={event => { onImage(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} />
        <button type="button" className="ui-button" disabled={!primary.supported || primary.hasScript} onClick={() => image.current?.click()}>{tr.importImage}</button>
        <p className="ui-hint">{tr.imageHint}</p>
      </>}
      {primary.kind === "subReport" && /\.yrf$/i.test(primary.localFields.reportName ?? "") &&
        <button type="button" className="ui-button" disabled={busy} onClick={onOpenLinked}>{tr.openLinkedYrf}</button>}
    </Section>}

    <Section id="text" title={tr.textSection}>
      <PropertyRow label={tr.stylePreset}>
        <select value="" disabled={!styled} onChange={event => { const preset = STYLES[event.target.value as keyof typeof STYLES]; if (preset) onStyle({ ...preset }); }}>
          <option value="">{tr.chooseStyle}</option>
          <option value="heading">{tr.styleHeading}</option><option value="body">{tr.styleBody}</option>
          <option value="muted">{tr.styleMuted}</option><option value="danger">{tr.styleDanger}</option>
        </select>
      </PropertyRow>
      <div className="ui-fields">
        <NumberField label={tr.styleSize} unit="pt" min={1} disabled={!styled} placeholder={mixed}
          value={common(styles.map(item => parseFloat(item["font-size"] ?? "9") || 9))} onCommit={size => onStyle({ "font-size": `${size}pt` })} />
      </div>
      {color(tr.styleColor, "color", "#111827")}
      <div className="ui-buttons">
        <div className="ui-buttons" role="group" aria-label={tr.styleTitle}>
          {toggle(tr.styleBold, "B", "font-weight", "bold", "normal", { fontWeight: 700 })}
          {toggle(tr.styleItalic, "I", "font-style", "italic", "normal", { fontStyle: "italic" })}
          {toggle(tr.styleUnderline, "U", "text-decoration", "underline", "none", { textDecoration: "underline" })}
        </div>
        <span className="gap" />
        <div className="ui-buttons" role="group" aria-label={tr.styleAlign}>
          {([["left", tr.textLeft, "text-left"], ["center", tr.textCenter, "text-center"], ["right", tr.textRight, "text-right"]] as const).map(([value, label, icon]) =>
            <IconButton key={value} icon={icon} label={label} pressed={align === value} disabled={!styled} onClick={() => onStyle({ "text-align": value })} />)}
        </div>
      </div>
    </Section>

    <Section id="appearance" title={tr.appearance}>
      {color(tr.fillColor, "background-color", "#ffffff")}
      {color(tr.borderColor, "border-color", "#cbd5e1")}
    </Section>

    {!many && <Section id="wrap" title={tr.wrapSection}>
      <WrapSelect word={key => tr[key]} value={layer ?? undefined} mixed={mixed} disabled={!removable || busy} onChange={next => onLayer(next === "behind" ? "back" : "front")}
        reasons={Object.fromEntries((["square", "topBottom", "tight", "through", "inline"] as const).map(mode => [mode, tr.wrapYrf]))} />
    </Section>}

    {!many && scalars.length > 0 && <Section id="advanced" title={tr.advanced} open={false}>
      <p className="ui-hint">{tr.objectPropertiesHint}</p>
      {scalars.map(([key, value]) => {
        const editable = !hasYrfScriptField(key) && (primary.supported || (!primary.hasScript && isYrfLocalField(primary.kind, key, value as string, primary.barcodeKind)));
        const apply = (event: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
          const next = typeof value === "number" ? Number(event.currentTarget.value) : event.currentTarget.value;
          if (next !== value) onScalar(key, next);
        };
        const flag = typeof value === "boolean" ? ["true", "false"] : editable && key === "visible" && !primary.supported ? ["0", "1"] : null;
        return <PropertyRow key={`${primary.path}.${key}.${value}`} label={key}>
          {flag ? <select disabled={!editable} aria-label={key} value={String(value)}
            onChange={event => onScalar(key, typeof value === "boolean" ? event.target.value === "true" : event.target.value)}>
            {flag.map(option => <option key={option} value={option}>{option}</option>)}
          </select>
            : primary.kind === "rtf" && key === "data" ? <textarea readOnly={!editable} aria-label={key} rows={3} maxLength={4000} defaultValue={String(value)} onBlur={apply} />
            : <input disabled={!editable} aria-label={key} type={typeof value === "number" ? "number" : "text"} defaultValue={String(value)} onBlur={apply} />}
        </PropertyRow>;
      })}
    </Section>}
  </>;
}
