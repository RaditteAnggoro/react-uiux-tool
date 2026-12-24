import { useState } from "react";
import { IconButton } from "../../ui/panel";
import type { ReportKey } from "./i18n";
import { STYLE_NAMES } from "./style-presets";

type Tr = (key: ReportKey) => string;

/** A list of named things to use again, with a field to save the selection as a new one. */
export function SavedItems({ tr, names, label, empty, useLabel, disabled, saveDisabled, onUse, onSave, onRemove }: {
  tr: Tr; names: string[]; label: string; empty: string; useLabel: ReportKey; disabled: boolean; saveDisabled: boolean;
  onUse: (index: number) => void; onSave: (name: string) => void; onRemove: (index: number) => void;
}) {
  const [name, setName] = useState("");
  const ready = !saveDisabled && !!name.trim();
  const save = () => { if (!ready) return; onSave(name.trim()); setName(""); };
  return <>
    {names.length ? <ul className="ui-list" aria-label={label}>
      {names.map((item, index) => <li key={item}>
        <button type="button" disabled={disabled} title={tr(useLabel).replace("{name}", item)} onClick={() => onUse(index)}>{item}</button>
        <IconButton icon="trash" label={tr("savedRemove").replace("{name}", item)} onClick={() => onRemove(index)} />
      </li>)}
    </ul> : <p className="ui-hint">{empty}</p>}
    <div className="ui-add-row">
      <input aria-label={`${label}: ${tr("savedName")}`} placeholder={tr("savedName")} maxLength={60} value={name} disabled={saveDisabled}
        onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); save(); } }} />
      <button type="button" className="ui-button" disabled={!ready} onClick={save}>{tr("savedSave")}</button>
    </div>
  </>;
}

/** Fixed presets first, then the styles kept in this report. */
export function StylePalette({ tr, disabled, onPreset, ...saved }: { tr: Tr; names: string[]; disabled: boolean; onPreset: (preset: string) => void;
  onUse: (index: number) => void; onSave: (name: string) => void; onRemove: (index: number) => void }) {
  return <>
    <SavedItems {...saved} tr={tr} label={tr("savedStyles")} empty={tr("savedStylesEmpty")} useLabel="savedStyleUse" disabled={disabled} saveDisabled={disabled} />
    <h4 className="ui-subhead">{tr("stylePreset")}</h4>
    <div className="ui-buttons">
      {STYLE_NAMES.map(([preset, label]) => <button key={preset} type="button" className="ui-button" disabled={disabled} onClick={() => onPreset(preset)}>{tr(label)}</button>)}
    </div>
  </>;
}
