import { useEffect, useState } from "react";
import type { ReportElement } from "../../../../src/reports/core/types";
import type { ReportKey } from "./i18n";
import { NumberField } from "../../ui/fields";
import { IconButton, PropertyRow } from "../../ui/panel";

type Row = Record<string, unknown>;
type Tr = (key: ReportKey) => string;
export const tableColumns = (props: Row): Row[] => Array.isArray(props.columns) ? props.columns as Row[] : [];

/** The columns as a short list. Only the chosen column shows its settings. */
export function TableColumns({ element, tr, onProps }: { element: ReportElement; tr: Tr; onProps: (patch: Row) => void }) {
  const columns = tableColumns(element.props);
  const [chosen, setChosen] = useState(0);
  useEffect(() => setChosen(0), [element.id]);
  const index = Math.min(chosen, columns.length - 1);
  const column = columns[index];
  const set = (patch: Row) => onProps({ columns: columns.map((item, i) => i === index ? { ...item, ...patch } : item) });
  const add = () => {
    const used = new Set(columns.map(item => String(item.key ?? "")));
    let next = 1;
    while (used.has(`column${next}`)) next += 1;
    onProps({ columns: [...columns, { key: `column${next}`, label: `Column ${next}`, width: 40, align: "left" }] });
    setChosen(columns.length);
  };
  const name = (key: ReportKey) => `${tr(key)} ${index + 1}`;
  return <div className="rs-table-columns" role="group" aria-label={tr("tableColumns")}>
    <div className="rs-list-head">
      <h4 className="ui-subhead">{tr("tableColumns")}</h4>
      <div className="ui-buttons">
        <IconButton icon="add" label={tr("addColumn")} onClick={add} />
        <IconButton icon="trash" label={`${tr("removeColumn")}${column ? ` ${index + 1}` : ""}`} disabled={!column}
          onClick={() => onProps({ columns: columns.filter((_, i) => i !== index) })} />
      </div>
    </div>
    <ol className="rs-column-list">
      {columns.map((item, i) => <li key={i}>
        <button type="button" aria-pressed={i === index} onClick={() => setChosen(i)}>
          <span>{String(item.label || item.key || i + 1)}</span><small>{String(item.key ?? "")}</small>
        </button>
      </li>)}
    </ol>
    {column && <div className="ui-fields" key={`${element.id}:${index}`}>
      <PropertyRow label={tr("columnKey")}><input aria-label={name("columnKey")} value={String(column.key ?? "")} onChange={event => set({ key: event.target.value })} /></PropertyRow>
      <PropertyRow label={tr("columnLabel")}><input aria-label={name("columnLabel")} value={String(column.label ?? "")} onChange={event => set({ label: event.target.value })} /></PropertyRow>
      <PropertyRow label={tr("columnGroup")}><input aria-label={name("columnGroup")} disabled={Array.isArray(element.props.headerRows)} value={String(column.headerGroup ?? "")} onChange={event => set({ headerGroup: event.target.value })} /></PropertyRow>
      <NumberField label={tr("columnWidth")} accessibleName={name("columnWidth")} min={1} value={Number(column.width ?? 1)} onCommit={width => set({ width })} />
      <PropertyRow label={tr("columnAlign")}><select aria-label={name("columnAlign")} value={String(column.align ?? "left")} onChange={event => set({ align: event.target.value })}>
        <option value="left">{tr("left")}</option><option value="center">{tr("center")}</option><option value="right">{tr("right")}</option>
      </select></PropertyRow>
      <PropertyRow label={tr("columnFormat")}><select aria-label={name("columnFormat")} value={String(column.format ?? (column.currency === true ? "currency" : "text"))} onChange={event => set({ format: event.target.value, currency: false })}>
        <option value="text">{tr("textFormat")}</option><option value="decimal">{tr("decimalFormat")}</option><option value="currency">{tr("currencyFormat")}</option><option value="percent">{tr("percentFormat")}</option>
      </select></PropertyRow>
      <NumberField label={tr("columnDecimals")} accessibleName={name("columnDecimals")} min={0} max={6} value={Number(column.decimals ?? 2)} onCommit={decimals => set({ decimals: Math.round(decimals) })} />
    </div>}
  </div>;
}

export function StaticRows({ element, tr, onProps }: { element: ReportElement; tr: Tr; onProps: (patch: Row) => void }) {
  const columns = tableColumns(element.props);
  const rows = Array.isArray(element.props.staticRows) ? element.props.staticRows as Row[] : [];
  return <div>
    <h4 className="ui-subhead">{tr("staticRows")}</h4>
    {rows.map((row, rowIndex) => <fieldset className="rs-column-settings" key={rowIndex}>
      <legend>{tr("row")} {rowIndex + 1}</legend>
      {columns.map((column, columnIndex) => {
        const key = String(column.key ?? "");
        return <PropertyRow key={columnIndex} label={String(column.label || column.key || columnIndex + 1)}>
          <input aria-label={`${tr("staticRows")} ${rowIndex + 1} ${String(column.key ?? columnIndex)}`} value={String(row[key] ?? "")}
            onChange={event => onProps({ staticRows: rows.map((item, i) => i === rowIndex ? { ...item, [key]: event.target.value } : item) })} />
        </PropertyRow>;
      })}
      <button type="button" className="ui-button danger" onClick={() => onProps({ staticRows: rows.filter((_, i) => i !== rowIndex) })}>{tr("removeRow")} {rowIndex + 1}</button>
    </fieldset>)}
    <button type="button" className="ui-button" onClick={() => onProps({ staticRows: [...rows, {}] })}>{tr("addRow")}</button>
  </div>;
}
