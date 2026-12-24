import { useState } from "react";
import type { PatchRequest } from "../../../../src/engine/types";
import type { Key } from "../../i18n";
import { PropertyRow, Section } from "../../ui/panel";

/** Adds a basic element with its first text, property, and event in one step. */
export default function InsertElement({ disabled, tr, onInsert }: {
  disabled: boolean; tr: (key: Key) => string; onInsert: (extra: Partial<PatchRequest>) => void;
}) {
  const [tag, setTag] = useState("button"), [text, setText] = useState("New button");
  const [name, setName] = useState(""), [value, setValue] = useState(""), [kind, setKind] = useState("string");
  const [event, setEvent] = useState(""), [handler, setHandler] = useState("");
  const typed = kind === "number" ? Number(value) : kind === "boolean" ? value === "true" : value;
  const valid = (!name || (kind === "boolean" || value !== "" && (kind !== "number" || Number.isFinite(Number(value))))) && !event === !handler;
  return <Section id="react-insert" title={tr("insertPrimitive")} open={false}>
    <PropertyRow label={tr("insertTag")}><select value={tag} onChange={change => setTag(change.target.value)}>
      {["div", "section", "p", "h2", "button", "span", "input"].map(item => <option key={item}>{item}</option>)}
    </select></PropertyRow>
    <PropertyRow label={tr("insertText")}><input value={text} onChange={change => setText(change.target.value)} /></PropertyRow>
    <PropertyRow label={tr("insertPropName")}><input value={name} placeholder="aria-label" onChange={change => setName(change.target.value)} /></PropertyRow>
    {name && <>
      <PropertyRow label={tr("insertValueType")}><select value={kind} onChange={change => setKind(change.target.value)}>
        {["string", "number", "boolean"].map(item => <option key={item}>{item}</option>)}
      </select></PropertyRow>
      <PropertyRow label={tr("insertPropValue")}>{kind === "boolean"
        ? <select value={value || "false"} onChange={change => setValue(change.target.value)}><option value="false">false</option><option value="true">true</option></select>
        : <input value={value} onChange={change => setValue(change.target.value)} />}</PropertyRow>
    </>}
    <PropertyRow label={tr("insertEvent")}><select value={event} onChange={change => { setEvent(change.target.value); if (!change.target.value) setHandler(""); }}>
      <option value="">{tr("notSet")}</option>
      {["onClick", "onChange", "onSubmit", "onBlur", "onFocus"].map(item => <option key={item}>{item}</option>)}
    </select></PropertyRow>
    {event && <>
      <PropertyRow label={tr("insertHandler")}><input value={handler} placeholder="handleSave" onChange={change => setHandler(change.target.value)} /></PropertyRow>
      <p className="ui-hint">{tr("insertHandlerHint")}</p>
    </>}
    <button type="button" className="ui-button" disabled={disabled || !valid} onClick={() => onInsert({
      name: tag, value: text, position: "inside",
      insertProps: name ? [{ name, value: typed }] : undefined,
      insertEvent: event && handler ? { name: event, handler } : undefined,
    })}>{tr("insert")}</button>
  </Section>;
}
