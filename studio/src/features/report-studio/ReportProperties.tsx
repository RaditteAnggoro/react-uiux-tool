import { useRef, useState } from "react";
import type { PageOrientation, PageSizeName, ReportBand, ReportDocumentV1, ReportElement } from "../../../../src/reports/core/types";
import { imagePosition } from "../../../../src/reports/core/image-position";
import type { ReportKey } from "./i18n";
import { STYLE_NAMES } from "./style-presets";
import { elementCaption, elementIcon } from "./ReportLayers";
import { StaticRows, TableColumns, tableColumns } from "./ReportTable";
import TableStructureEditor from "./TableStructureEditor";
import TableRulesEditor from "./TableRulesEditor";
import { Icon } from "../../ui/icons";
import { ColorField, NumberField } from "../../ui/fields";
import { IconButton, IconCheck, PropertyRow, Section } from "../../ui/panel";

type Row = Record<string, unknown>;
type Tr = (key: ReportKey) => string;
export type AlignMode = "left" | "right" | "centerH" | "top" | "bottom" | "middleV";

const TEXT_TYPES = new Set(["text", "field", "table", "crosstab", "pageNumber"]);
const TOTAL_PATH = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)+$/;
const PAGE_SIZES: Record<string, [number, number]> = { A4: [210, 297], A5: [148, 210], Letter: [215.9, 279.4], Legal: [215.9, 355.6] };

export interface ReportPropertiesProps {
  tr: Tr;
  language: "en" | "id";
  elements: ReportElement[];
  /** Objects in more than one section have no shared vertical origin. */
  spansBands: boolean;
  layoutLocked: boolean;
  deleteLocked: boolean;
  isGroup: boolean;
  moveTargets: ReportBand[];
  sampleFields: string[];
  datasets: string[];
  onProps: (patch: Row) => void;
  onElement: (patch: Partial<ReportElement>) => void;
  onBox: (box: (element: ReportElement) => Partial<ReportElement["box"]>) => void;
  onPreset: (preset: string) => void;
  onAlign: (mode: AlignMode) => void;
  onGroup: () => void;
  onUngroup: () => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onMoveToSection: (bandId: string) => void;
  onImage: (file: File | undefined) => void;
  onCrop: () => void;
}

/** The value every selected object shares, or `null` when they differ. */
function shared<T>(elements: ReportElement[], pick: (element: ReportElement) => T): T | null {
  const first = pick(elements[0]!);
  return elements.every(element => pick(element) === first) ? first : null;
}

export default function ReportProperties(props: ReportPropertiesProps) {
  const { tr, language, elements, spansBands, layoutLocked, deleteLocked, onProps, onElement, onBox } = props;
  const element = elements[0]!;
  const many = elements.length > 1;
  const mixed = tr("mixed");
  const image = useRef<HTMLInputElement>(null);
  const [destination, setDestination] = useState("");
  const [totalPath, setTotalPath] = useState("");
  const all = (test: (item: ReportElement) => boolean) => elements.every(test);
  const number = (key: string, fallback: number) => shared(elements, item => Number(item.props[key] ?? fallback));
  const on = (key: string) => all(item => item.props[key] === true);
  const flag = (key: string, icon: string, label: ReportKey) => <IconCheck icon={icon} label={tr(label)} checked={on(key)}
    onChange={checked => onProps({ [key]: checked })} />;
  const isText = all(item => TEXT_TYPES.has(item.type));
  const isLine = all(item => item.type === "line");
  const isWords = all(item => item.type === "text" || item.type === "field");
  const bold = all(item => Number(item.props.fontWeight ?? 400) >= 600);
  const align = shared(elements, item => String(item.props.align ?? "left"));
  const list = shared(elements, item => item.props.list === "bullet" || item.props.list === "number" ? item.props.list : "");
  const minX = Math.min(...elements.map(item => item.box.x)), minY = Math.min(...elements.map(item => item.box.y));
  const table = !many && element.type === "table";
  const columns = tableColumns(element.props);
  const conditional = !many && (element.type === "text" || element.type === "field");
  const rules = Array.isArray(element.conditions) ? element.conditions : [];
  const rule = rules[0] && typeof rules[0] === "object" && !Array.isArray(rules[0]) ? rules[0] as Row : {};
  const setRule = (patch: Row) => onElement({ conditions: [{ ...rule, ...patch }, ...rules.slice(1)] });
  const path = String(element.bindings?.path ?? "");
  const bind = (value: string) => onElement({ bindings: { ...element.bindings, path: value } });
  const toggle = (key: string, label: ReportKey, glyph: string, active: boolean, patch: Row, style?: React.CSSProperties) =>
    <button key={key} type="button" className="ui-icon-button" aria-label={tr(label)} title={tr(label)} aria-pressed={active} onClick={() => onProps(patch)}>
      <span style={style}>{glyph}</span>
    </button>;
  const style = <PropertyRow label={tr("stylePreset")}>
    <select value="" onChange={event => props.onPreset(event.target.value)}>
      <option value="">{tr("chooseStyle")}</option>
      {STYLE_NAMES.map(([preset, label]) => <option key={preset} value={preset}>{tr(label)}</option>)}
    </select>
  </PropertyRow>;

  return <>
    <div className="ui-object-head">
      <Icon name={many ? "layers" : elementIcon(element.type)} size={16} />
      <span className="ui-object-name" title={many ? undefined : element.id}>
        {many ? tr("multipleSelection").replace("{count}", String(elements.length)) : <>{elementCaption(element)}<small>{element.type}</small></>}
      </span>
      <div className="ui-buttons">
        {flag("layoutLocked", "position", "lockPosition")}
        {flag("contentLocked", "pencil", "lockContents")}
        {flag("deleteLocked", "shield", "lockDeletion")}
        {flag("outputHidden", "eye-off", "hideOutput")}
        <span className="gap" />
        <IconButton icon="duplicate" label={tr("dupe")} title={`${tr("dupe")} (Ctrl+D)`} onClick={props.onDuplicate} />
        <IconButton icon="trash" label={tr("remove")} title={deleteLocked ? tr("deletionLocked") : `${tr("remove")} (Delete)`} disabled={deleteLocked} onClick={props.onRemove} />
      </div>
      {on("contentLocked") && <p className="ui-hint" role="status">{tr("contentLocked")}</p>}
    </div>

    <Section id="transform" title={tr("transform")}>
      {many && <div className="ui-buttons" role="group" aria-label={tr("alignObjects")}>
        {([["left", "alignLeft", "align-left"], ["centerH", "alignCenterH", "align-center"], ["right", "alignRight", "align-right"],
          ["top", "alignTop", "align-top"], ["middleV", "alignMiddleV", "align-middle"], ["bottom", "alignBottom", "align-bottom"]] as const).map(([mode, label, icon]) =>
          <IconButton key={mode} icon={icon} label={tr(label)} disabled={spansBands || layoutLocked} onClick={() => props.onAlign(mode)} />)}
      </div>}
      {spansBands && <p className="ui-hint">{tr("sameBandRequired")}</p>}
      <div className="ui-grid">
        <NumberField label={tr("x")} title={tr("positionX")} unit="mm" min={0} value={minX} disabled={layoutLocked} onCommit={value => onBox(item => ({ x: item.box.x + value - minX }))} />
        <NumberField label={tr("y")} title={tr("positionY")} unit="mm" min={0} value={spansBands ? null : minY} placeholder={mixed} disabled={layoutLocked || spansBands} onCommit={value => onBox(item => ({ y: item.box.y + value - minY }))} />
        <NumberField label={tr("width")} title={tr("widthFull")} unit="mm" min={0.1} value={shared(elements, item => item.box.width)} placeholder={mixed} disabled={layoutLocked} onCommit={width => onBox(() => ({ width }))} />
        <NumberField label={tr("height")} title={tr("heightFull")} unit="mm" min={0.1} value={shared(elements, item => item.box.height)} placeholder={mixed} disabled={layoutLocked} onCommit={height => onBox(() => ({ height }))} />
      </div>
      <div className="ui-fields"><NumberField label={tr("rotation")} unit="°" value={number("rotation", 0)} placeholder={mixed} onCommit={rotation => onProps({ rotation })} /></div>
    </Section>

    {!many && !["line", "rect", "spacer"].includes(element.type) && <Section id="content" title={tr("contentAndData")}>
      {"text" in element.props && <label className="ui-stack"><span>{tr("content")}</span>
        <textarea rows={3} value={String(element.props.text ?? "")} onChange={event => onProps({ text: event.target.value })} /></label>}
      {"label" in element.props && <PropertyRow label={tr("label")}><input value={String(element.props.label ?? "")} onChange={event => onProps({ label: event.target.value })} /></PropertyRow>}
      {(element.type === "field" || table) && <PropertyRow label={tr("bindingPath")}><input value={path} placeholder={table ? "lines" : "invoice.number"} onChange={event => bind(event.target.value)} /></PropertyRow>}
      {element.type === "field" && <>
        {props.sampleFields.length > 0 && <PropertyRow label={tr("chooseSampleField")}>
          <select value={props.sampleFields.includes(path) ? path : ""} onChange={event => { if (event.target.value) bind(event.target.value); }}>
            <option value="">—</option>{props.sampleFields.map(field => <option key={field} value={field}>{field}</option>)}
          </select>
        </PropertyRow>}
        <PropertyRow label={tr("expression")}><input placeholder="SUM(group.principal)" value={String(element.props.expression ?? "")} onChange={event => onProps({ expression: event.target.value })} /></PropertyRow>
      </>}
      {table && props.datasets.length > 0 && <PropertyRow label={tr("dataset")}>
        <select value={path.split(".")[0]} onChange={event => bind(event.target.value)}>
          {!props.datasets.includes(path.split(".")[0]!) && <option value={path.split(".")[0]}>—</option>}
          {props.datasets.map(dataset => <option key={dataset} value={dataset}>{dataset}</option>)}
        </select>
      </PropertyRow>}
      {table && <TableColumns element={element} tr={tr} onProps={onProps} />}
      {element.type === "barcode" && <>
        <PropertyRow label={tr("barcodeKind")}><select value={String(element.props.barcodeKind)} onChange={event => onProps({ barcodeKind: event.target.value })}>
          <option value="code128">Code 128</option><option value="qrcode">QR Code</option>
        </select></PropertyRow>
        <PropertyRow label={tr("barcodeValue")}><input maxLength={256} value={String(element.props.barcodeValue ?? "")} onChange={event => onProps({ barcodeValue: event.target.value })} /></PropertyRow>
        <PropertyRow label={tr("barcodeBinding")}><input placeholder="invoice.number" value={path} onChange={event => onElement({ bindings: { path: event.target.value } })} /></PropertyRow>
      </>}
      {element.type === "image" && <>
        <input ref={image} type="file" accept="image/png,image/jpeg,image/webp" hidden
          onChange={event => { props.onImage(event.target.files?.[0]); event.currentTarget.value = ""; }} />
        {typeof element.props.src === "string" && element.props.src.startsWith("data:image") && <img className="rs-image-thumb" src={element.props.src} alt="" />}
        <div className="ui-buttons">
          <button type="button" className="ui-button" onClick={() => image.current?.click()}>{tr("chooseImage")}</button>
          {typeof element.props.src === "string" && element.props.src.startsWith("data:image") &&
            <button type="button" className="ui-button" disabled={element.props.contentLocked === true} onClick={props.onCrop}>{tr("cropImage")}</button>}
        </div>
        <p className="ui-hint">{tr("imagePasteHint")} {tr("imageImportHint")}</p>
        <PropertyRow label={tr("imageAlt")}><input value={String(element.props.alt ?? "")} onChange={event => onProps({ alt: event.target.value })} /></PropertyRow>
        <PropertyRow label={tr("imageFit")}><select value={String(element.props.fit ?? "contain")} onChange={event => onProps({ fit: event.target.value })}>
          <option value="contain">{tr("fitContain")}</option><option value="cover">{tr("fitCover")}</option>
        </select></PropertyRow>
        <div className="ui-fields">
          {([["positionX", "imagePositionX"], ["positionY", "imagePositionY"]] as const).map(([key, label]) =>
            <NumberField key={key} label={tr(label)} min={0} max={100} value={imagePosition(element.props[key])} onCommit={value => onProps({ [key]: imagePosition(value) })} />)}
        </div>
      </>}
    </Section>}

    {isText && <Section id="text" title={tr("textSection")}>
      {style}
      <PropertyRow label={tr("fontFamily")}>
        <input value={shared(elements, item => String(item.props.font ?? "")) ?? ""} placeholder={shared(elements, item => String(item.props.font ?? "")) === null ? mixed : "Helvetica, Arial"}
          onChange={event => onProps({ font: event.target.value || undefined })} />
      </PropertyRow>
      <div className="ui-fields">
        <NumberField label={tr("fontSize")} unit="pt" min={1} value={number("fontSize", 9)} placeholder={mixed} onCommit={fontSize => onProps({ fontSize })} />
      </div>
      <PropertyRow label={tr("fontWeight")}>
        <select value={shared(elements, item => String(item.props.fontWeight ?? "400")) ?? ""} onChange={event => onProps({ fontWeight: Number(event.target.value) })}>
          {shared(elements, item => String(item.props.fontWeight ?? "400")) === null && <option value="">{mixed}</option>}
          {[300, 400, 600, 700].map(weight => <option key={weight} value={weight}>{weight}</option>)}
        </select>
      </PropertyRow>
      <ColorField label={tr("color")} value={shared(elements, item => item.props.color)} fallback="#111827" emptyText={tr("notSet")} mixedText={mixed} onChange={color => onProps({ color })} />
      <div className="ui-buttons" role="group" aria-label={tr("textSection")}>
        {toggle("bold", "bold", "B", bold, { fontWeight: bold ? 400 : 700 }, { fontWeight: 700 })}
        {toggle("italic", "italic", "I", on("italic"), { italic: !on("italic") }, { fontStyle: "italic" })}
        {toggle("underline", "underline", "U", on("underline"), { underline: !on("underline") }, { textDecoration: "underline" })}
        {toggle("strike", "strike", "S", on("strike"), { strike: !on("strike") }, { textDecoration: "line-through" })}
        {isWords && <>
          <span className="gap" />
          <IconButton icon="bullets" label={tr("bulletList")} pressed={list === "bullet"} onClick={() => onProps({ list: list === "bullet" ? undefined : "bullet" })} />
          <IconButton icon="numbers" label={tr("numberList")} pressed={list === "number"} onClick={() => onProps({ list: list === "number" ? undefined : "number" })} />
        </>}
      </div>
      <div className="ui-buttons" role="group" aria-label={tr("align")}>
        {([["left", "left", "text-left"], ["center", "center", "text-center"], ["right", "right", "text-right"], ["justify", "alignJustify", "text-justify"]] as const).map(([value, label, icon]) =>
          <IconButton key={value} icon={icon} label={tr(label)} pressed={align === value} onClick={() => onProps({ align: value })} />)}
      </div>
      <div className="ui-fields">
        <NumberField label={tr("lineHeight")} min={0.1} value={number("lineHeight", 1.3)} placeholder={mixed} onCommit={lineHeight => onProps({ lineHeight })} />
        <NumberField label={tr("letterSpacing")} unit="pt" value={number("letterSpacing", 0)} placeholder={mixed} onCommit={letterSpacing => onProps({ letterSpacing })} />
      </div>
      {isWords && <label className="ui-check"><input type="checkbox" checked={all(item => item.props.wrap !== false)} onChange={event => onProps({ wrap: event.target.checked })} />{tr("wrapText")}</label>}
    </Section>}

    <Section id="appearance" title={tr("appearance")}>
      {!isText && !isLine && style}
      {isLine ? <ColorField label={tr("color")} value={shared(elements, item => item.props.borderColor ?? item.props.color)} fallback="#cbd5e1" emptyText={tr("notSet")} mixedText={mixed}
        onChange={color => onProps(elements.some(item => item.props.borderColor !== undefined) ? { borderColor: color } : { color })} /> : <>
        <ColorField label={tr("background")} value={shared(elements, item => item.props.background)} fallback="#ffffff" emptyText={tr("notSet")} mixedText={mixed} onChange={background => onProps({ background })} />
        <ColorField label={tr("borderColor")} value={shared(elements, item => item.props.borderColor ?? (item.type === "rect" ? item.props.color : undefined))} fallback="#cbd5e1" emptyText={tr("notSet")} mixedText={mixed}
          onChange={borderColor => onProps({ borderColor, borderWidth: Number(element.props.borderWidth ?? element.props.strokeWidth ?? 0) || 0.3 })} />
        <div className="ui-fields"><NumberField label={tr("borderWidth")} unit="mm" min={0} value={shared(elements, item => Number(item.props.borderWidth ?? (item.type === "rect" ? item.props.strokeWidth : 0) ?? 0))} placeholder={mixed} onCommit={borderWidth => onProps({ borderWidth })} /></div>
      </>}
      {table && <>
        <ColorField label={tr("tableHeaderColor")} value={element.props.tableHeaderColor} fallback="#f1f4f8" emptyText={tr("notSet")} mixedText={mixed} onChange={tableHeaderColor => onProps({ tableHeaderColor })} />
        <ColorField label={tr("tableBorderColor")} value={element.props.tableBorderColor} fallback="#bfc9d6" emptyText={tr("notSet")} mixedText={mixed} onChange={tableBorderColor => onProps({ tableBorderColor })} />
        <div className="ui-fields"><NumberField label={tr("tableBorderWidth")} min={0} max={3} value={Number(element.props.tableBorderWidth ?? 0.2)} onCommit={tableBorderWidth => onProps({ tableBorderWidth })} /></div>
      </>}
    </Section>

    {(table || many || element.groupId || props.moveTargets.length > 0) && <Section id="layout" title={tr("layoutSection")}>
      {table && <>
        <div className="ui-fields"><NumberField label={tr("rowHeight")} min={2} value={Number(element.props.rowHeight ?? 7)} onCommit={rowHeight => onProps({ rowHeight })} /></div>
        <label className="ui-check"><input type="checkbox" checked={element.props.headerRepeat !== false} onChange={event => onProps({ headerRepeat: event.target.checked })} />{tr("repeatTableHeader")}</label>
      </>}
      {(many || element.groupId) && <div className="ui-buttons">
        {props.isGroup || !many
          ? <button type="button" className="ui-button" onClick={props.onUngroup}>{tr("ungroup")}</button>
          : <button type="button" className="ui-button" onClick={props.onGroup}>{tr("group")}</button>}
      </div>}
      {props.moveTargets.length > 0 && <>
        <PropertyRow label={tr("moveToSection")}>
          <select value={destination} onChange={event => setDestination(event.target.value)}>
            <option value="">{tr("selectSection")}</option>
            {props.moveTargets.map(band => <option key={band.id} value={band.id}>{band.label ?? band.kind} · {band.id}</option>)}
          </select>
        </PropertyRow>
        <button type="button" className="ui-button" disabled={!destination} onClick={() => { props.onMoveToSection(destination); setDestination(""); }}>{tr("moveObjects")}</button>
      </>}
    </Section>}

    {(conditional || table) && <Section id="advanced" title={tr("advanced")} open={false}>
      {element.type === "field" && <div className="rs-total-builder">
        <h4 className="ui-subhead">{tr("totalBuilder")}</h4><p className="ui-hint">{tr("totalHint")}</p>
        <PropertyRow label={tr("totalPath")}><input value={totalPath} onChange={event => setTotalPath(event.target.value)} placeholder="lines.amount" /></PropertyRow>
        {totalPath && !TOTAL_PATH.test(totalPath) && <p className="ui-hint rs-error">{tr("totalInvalid")}</p>}
        <button className="ui-button" type="button" disabled={!TOTAL_PATH.test(totalPath)} onClick={() => onProps({ expression: `FORMAT_NUMBER(SUM(${totalPath}), 2)` })}>{tr("totalApply")}</button>
      </div>}
      {conditional && <div className="rs-conditional">
        <h4 className="ui-subhead">{tr("conditionalStyle")}</h4>
        <p className="ui-hint">{language === "id" ? "Contoh: invoice.total > 1000000. Berlaku pada Preview dan PDF." : "Example: invoice.total > 1000000. Applies to Preview and PDF."}</p>
        <PropertyRow label={tr("conditionalWhen")}><input value={String(rule.when ?? "")} onChange={event => setRule({ when: event.target.value })} placeholder="invoice.total > 1000000" /></PropertyRow>
        <ColorField label={tr("conditionalColor")} value={rule.color} fallback="#111827" emptyText={tr("notSet")} mixedText={mixed} onChange={color => setRule({ color })} />
        <ColorField label={tr("conditionalFill")} value={rule.background} fallback="#ffffff" emptyText={tr("notSet")} mixedText={mixed} onChange={background => setRule({ background })} />
        {rules.length > 0 && <button type="button" className="ui-button danger" onClick={() => onElement({ conditions: rules.slice(1) })}>{tr("conditionalRemove")}</button>}
      </div>}
      {table && <>
        <TableRulesEditor props={element.props} language={language} onChange={onProps} />
        <TableStructureEditor props={element.props} columns={columns} language={language}
          onChange={(patch, remove = []) => onProps({ ...patch, ...Object.fromEntries(remove.map(key => [key, undefined])) })} />
        <StaticRows element={element} tr={tr} onProps={onProps} />
      </>}
    </Section>}
  </>;
}

/** Settings of the page and of the chosen section, shown while no object is selected. */
export function PageProperties({ document, band, tr, onDocument, onBand }: {
  document: ReportDocumentV1; band: ReportBand | undefined; tr: Tr;
  onDocument: (patch: Partial<ReportDocumentV1>) => void;
  onBand: (patch: Partial<ReportBand>) => void;
}) {
  const { page } = document;
  const holder = band && (band.kind === "pageHeader" || band.kind === "pageFooter");
  return <>
    <Section id="page" title={tr("page")}>
      <PropertyRow label={tr("pageSize")}>
        <select value={page.size} onChange={event => {
          const size = event.target.value as PageSizeName;
          const [short, long] = PAGE_SIZES[size] ?? PAGE_SIZES.A4!;
          onDocument({ page: { ...page, size, width: page.orientation === "landscape" ? long : short, height: page.orientation === "landscape" ? short : long } });
        }}>
          {!PAGE_SIZES[page.size] && <option value={page.size}>{page.size}</option>}
          {Object.keys(PAGE_SIZES).map(size => <option key={size} value={size}>{size}</option>)}
        </select>
      </PropertyRow>
      <PropertyRow label={tr("orientation")}>
        <select value={page.orientation} onChange={event =>
          onDocument({ page: { ...page, orientation: event.target.value as PageOrientation, width: page.height, height: page.width } })}>
          <option value="portrait">{tr("portrait")}</option><option value="landscape">{tr("landscape")}</option>
        </select>
      </PropertyRow>
      <div role="group" aria-label={tr("margins")}>
        <h4 className="ui-subhead">{tr("margins")}</h4>
        <div className="ui-grid rs-margins">
          {([["top", "marginTop"], ["bottom", "marginBottom"], ["left", "left"], ["right", "right"]] as const).map(([side, label]) =>
            <NumberField key={side} label={tr(label)} min={0} value={page.margins[side]} onCommit={value => onDocument({ page: { ...page, margins: { ...page.margins, [side]: value } } })} />)}
        </div>
      </div>
      <p className="ui-hint">{tr("selectElement")}</p>
    </Section>
    {band && <Section id="band" title={`${tr("sectionTitle")}: ${band.label || band.kind}`}>
      <PropertyRow label={tr("sectionName")}><input value={band.label ?? ""} placeholder={band.kind} onChange={event => onBand({ label: event.target.value.trim() ? event.target.value : undefined })} /></PropertyRow>
      <div className="ui-fields"><NumberField label={tr("sectionHeight")} unit="mm" max={page.height}
        min={Math.max(1, ...band.elements.map(element => element.box.y + element.box.height))} value={band.height} onCommit={height => onBand({ height })} /></div>
      <label className="ui-check"><input type="checkbox" checked={band.pageBreakBefore === true} onChange={event => onBand({ pageBreakBefore: event.target.checked })} />{tr("pageBreakBefore")}</label>
      {(!holder || band.repeat === false) && !band.elements.some(element => element.type === "table" || element.props.flowText === true) &&
        <label className="ui-check"><input type="checkbox" checked={band.keepWithNext === true} onChange={event => onBand({ keepWithNext: event.target.checked })} />{tr("keepWithNext")}</label>}
      {holder && <label className="ui-check"><input type="checkbox" checked={band.repeat !== false} onChange={event => onBand({ repeat: event.target.checked })} />{tr("repeat")}</label>}
    </Section>}
  </>;
}
