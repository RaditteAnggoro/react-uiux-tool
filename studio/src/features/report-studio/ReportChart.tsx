import { useMemo } from "react";
import type { ReportElement } from "../../../../src/reports/core/types";
import { asRecord, datasetRows } from "../../../../src/reports/core/data";
import { CHART_COLOR, CHART_TYPES, chartPath, hasOneColor, renderChartSvg, reportChartOptions } from "../../../../src/reports/renderers/chart";
import { ColorField, NumberField, TextField } from "../../ui/fields";
import { IconButton, PropertyRow } from "../../ui/panel";
import { chartColumns, rowPaths } from "./sample-data";
import type { ReportKey } from "./i18n";

type Row = Record<string, unknown>;
type Tr = (key: ReportKey) => string;
const TYPE_NAMES: Record<(typeof CHART_TYPES)[number], ReportKey> = { bar: "chartBar", line: "chartLine", pie: "chartPie" };

/** The chart as the output draws it. As an image it cannot run or load anything. */
export function ChartView({ element, locale, data }: { element: ReportElement; locale: string; data?: Row }) {
  const path = chartPath(element);
  const svg = useMemo(() => path && !datasetRows(data, path).length ? null : renderChartSvg(reportChartOptions(element, data, locale)), [element, path, data, locale]);
  if (!svg) return <span className="rs-image-stub">{path}</span>;
  return <img className="rs-image" src={`data:image/svg+xml,${encodeURIComponent(svg)}`} alt={String(element.props.title || "Chart")} />;
}

export function ChartSettings({ element, tr, data, datasets, onProps, onElement }: {
  element: ReportElement; tr: Tr; data?: Row; datasets: string[];
  onProps: (patch: Row) => void; onElement: (patch: Partial<ReportElement>) => void;
}) {
  const { props } = element;
  const path = chartPath(element);
  const paths = [...new Set([...rowPaths(data), ...datasets, ...(path ? [path] : [])])];
  const rows = datasetRows(data, path).map(asRecord);
  const columns = Object.keys(rows[0] ?? {});
  const type = CHART_TYPES.find(value => value === props.chartType) ?? "bar";
  const bind = (next: string) => {
    const found = chartColumns(datasetRows(data, next).map(asRecord));
    onElement({ bindings: { ...element.bindings, path: next }, props: { ...props, ...(next ? found : {}) } });
  };
  const column = (key: "categoryKey" | "valueKey", label: ReportKey, fallback: string) => {
    const value = String(props[key] ?? fallback);
    return <PropertyRow label={tr(label)}>{columns.length
      ? <select value={value} onChange={event => onProps({ [key]: event.target.value })}>
          {[...new Set([value, ...columns])].map(name => <option key={name} value={name}>{name}</option>)}
        </select>
      : <TextField value={value} accessibleName={tr(label)} onCommit={next => onProps({ [key]: next.trim() || undefined })} />}
    </PropertyRow>;
  };
  const labels = Array.isArray(props.labels) ? props.labels.map(String) : [];
  const values = Array.isArray(props.values) ? props.values : [];
  const typed = Array.from({ length: Math.max(labels.length, values.length) }, (_, index) => ({ label: labels[index] ?? "", value: Number(values[index] ?? 0) || 0 }));
  const setTyped = (next: typeof typed) => onProps({ labels: next.map(row => row.label), values: next.map(row => row.value) });
  const change = (index: number, patch: Partial<(typeof typed)[number]>) => setTyped(typed.map((row, at) => at === index ? { ...row, ...patch } : row));

  return <>
    <PropertyRow label={tr("chartType")}>
      <select value={type} onChange={event => onProps({ chartType: event.target.value })}>
        {CHART_TYPES.map(value => <option key={value} value={value}>{tr(TYPE_NAMES[value])}</option>)}
      </select>
    </PropertyRow>
    <PropertyRow label={tr("chartTitle")}><input value={String(props.title ?? "")} onChange={event => onProps({ title: event.target.value })} /></PropertyRow>
    {hasOneColor(element) && <ColorField label={tr("chartColor")} value={props.color ?? CHART_COLOR} fallback={CHART_COLOR} emptyText={tr("notSet")} onChange={color => onProps({ color })} />}
    {Array.isArray(props.series) ? <p className="ui-hint">{tr("chartSeriesHint")}</p> : <>
      <PropertyRow label={tr("chartData")}>
        <select value={path} onChange={event => bind(event.target.value)}>
          <option value="">{tr("chartTyped")}</option>
          {paths.map(name => <option key={name} value={name}>{name}</option>)}
        </select>
      </PropertyRow>
      {path ? <>
        {column("categoryKey", "chartCategory", "label")}
        {column("valueKey", "chartValue", "value")}
        <p className="ui-hint">{tr("chartDataHint")}</p>
      </> : <div className="rs-chart-rows" role="group" aria-label={tr("chartTyped")}>
        {typed.map((row, index) => <div key={index}>
          <TextField value={row.label} accessibleName={`${tr("chartCategory")} ${index + 1}`} onCommit={label => change(index, { label })} />
          <NumberField label="" accessibleName={`${tr("chartValue")} ${index + 1}`} value={row.value} onCommit={value => change(index, { value })} />
          <IconButton icon="trash" label={`${tr("removeRow")} ${index + 1}`} onClick={() => setTyped(typed.filter((_, at) => at !== index))} />
        </div>)}
        <button type="button" className="ui-button" disabled={typed.length >= 40} onClick={() => setTyped([...typed, { label: `${typed.length + 1}`, value: 0 }])}>{tr("addRow")}</button>
      </div>}
    </>}
  </>;
}
