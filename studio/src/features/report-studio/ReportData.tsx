import { useState } from "react";
import { MAX_LINKED_REPORTS, validSubreportPath } from "../../../../src/reports/core/subreport";
import type { ReportDocumentV1 } from "../../../../src/reports/core/types";
import type { ReportKey } from "./i18n";
import { IconButton, PropertyRow } from "../../ui/panel";

type Props = { document: ReportDocumentV1; tr: (key: ReportKey) => string; onChange: (patch: Partial<ReportDocumentV1>) => void };
type Parameter = ReportDocumentV1["parameters"][number];

export function ReportParameters({ document, tr, onChange }: Props) {
  const { parameters } = document;
  const set = (index: number, next: Parameter) => onChange({ parameters: parameters.map((item, i) => i === index ? next : item) });
  const add = () => {
    const used = new Set(parameters.map(item => item.id));
    let index = 1;
    while (used.has(`parameter-${index}`)) index += 1;
    onChange({ parameters: [...parameters, { id: `parameter-${index}`, type: "string", required: false }] });
  };
  return <>
    {parameters.length > 0 && <ul className="rs-params">{parameters.map((parameter, index) => {
      const setDefault = (value: string) => set(index, { ...parameter,
        defaultValue: value === "" ? undefined : parameter.type === "boolean" ? value === "true" : value });
      const defaultName = `${tr("parameterDefault")} ${parameter.id}`;
      return <li key={index}>
        <PropertyRow label={tr("parameterName")}>
          <input aria-label={`${tr("parameterName")} ${parameter.id}`} value={parameter.id} onChange={event => set(index, { ...parameter, id: event.target.value })} />
        </PropertyRow>
        <PropertyRow label={tr("parameterType")}>
          <select aria-label={`${tr("parameterType")} ${parameter.id}`} value={parameter.type}
            onChange={event => set(index, { id: parameter.id, required: parameter.required, type: event.target.value as Parameter["type"] })}>
            {(["string", "number", "boolean", "date"] as const).map(type => <option key={type} value={type}>{tr(`datasetType_${type}`)}</option>)}
          </select>
        </PropertyRow>
        <PropertyRow label={tr("parameterDefault")}>{parameter.type === "boolean"
          ? <select aria-label={defaultName} value={parameter.defaultValue === undefined ? "" : String(parameter.defaultValue)} onChange={event => setDefault(event.target.value)}>
              <option value="">—</option><option value="true">true</option><option value="false">false</option>
            </select>
          : <input aria-label={defaultName} type={parameter.type === "date" ? "date" : "text"} value={String(parameter.defaultValue ?? "")} onChange={event => setDefault(event.target.value)} />}
        </PropertyRow>
        <div className="rs-list-head">
          <label className="ui-check"><input type="checkbox" checked={parameter.required} onChange={event => set(index, { ...parameter, required: event.target.checked })} />{tr("datasetRequired")}</label>
          <IconButton icon="trash" label={`${tr("removeParameter")} ${parameter.id}`} onClick={() => onChange({ parameters: parameters.filter((_, i) => i !== index) })} />
        </div>
      </li>;
    })}</ul>}
    <button type="button" className="ui-button" onClick={add}>{tr("addParameter")}</button>
    <p className="ui-hint">{tr("parametersHint")}</p>
  </>;
}

export function LinkedReports({ document, tr, onChange, onArguments }: Props & { onArguments: (link: string) => void }) {
  const [path, setPath] = useState("");
  const link = path.trim();
  const links = document.linkedReports ?? [];
  const unlink = (target: string) => {
    const next = { ...document.linkedReportArguments };
    delete next[target];
    onChange({ linkedReports: links.filter(item => item !== target), linkedReportArguments: Object.keys(next).length ? next : undefined });
  };
  return <>
    <p className="ui-hint">{tr("linkedReportsHint")}</p>
    <PropertyRow label={tr("linkedReportPath")}><input value={path} maxLength={240} onChange={event => setPath(event.target.value)} /></PropertyRow>
    <button type="button" className="ui-button" disabled={!validSubreportPath(link) || links.includes(link) || links.length >= MAX_LINKED_REPORTS}
      onClick={() => { onChange({ linkedReports: [...links, link] }); setPath(""); }}>{tr("linkReport")}</button>
    {links.length > 0 && <ul className="rs-params">{links.map(item => <li key={item}>
      <span>{item}</span>
      <div className="ui-buttons">
        <button type="button" className="ui-button" aria-label={`${tr("linkedArguments")} ${item}`} onClick={() => onArguments(item)}>{tr("linkedArguments")}</button>
        <button type="button" className="ui-button" aria-label={`${tr("unlinkReport")} ${item}`} onClick={() => unlink(item)}>{tr("unlinkReport")}</button>
      </div>
    </li>)}</ul>}
  </>;
}
