import { useState } from "react";
import type { PatchRequest } from "../../../../src/engine/types";
import type { Key } from "../../i18n";
import { PropertyRow, Section } from "../../ui/panel";
import { hasLines, newElement } from "./new-elements";

type Place = "inside" | "before" | "after";

const startText = (tag: string) => newElement(tag === "ol" ? "ul" : tag)?.text ?? "";

/** Adds a basic element with its first text, property, and event in one step. */
export default function InsertElement({ busy, inside, beside, tr, onInsert }: {
  busy: boolean;
  /** Whether the selected element can hold new content, and whether its container can take some next to it. */
  inside: boolean; beside: boolean; tr: (key: Key) => string; onInsert: (extra: Partial<PatchRequest>) => void;
}) {
  const [tag, setTag] = useState("button"), [text, setText] = useState("New button");
  const [name, setName] = useState(""), [value, setValue] = useState(""), [kind, setKind] = useState("string");
  const [chosen, setPlace] = useState<Place>("inside");
  const place = chosen === "inside" ? inside || !beside ? "inside" : "after" : beside ? chosen : "inside";
  const disabled = busy || !(place === "inside" ? inside : beside);
  const [event, setEvent] = useState(""), [handler, setHandler] = useState("");
  const typed = kind === "number" ? Number(value) : kind === "boolean" ? value === "true" : value;
  const valid = (!name || (kind === "boolean" || value !== "" && (kind !== "number" || Number.isFinite(Number(value))))) && !event === !handler;
  // Each element starts with the text of its button in the palette, until another text is typed.
  const chooseTag = (next: string) => { if (text === startText(tag)) setText(startText(next)); setTag(next); };
  return <Section id="react-insert" title={tr("insertPrimitive")} open={false}>
    <PropertyRow label={tr("insertTag")}><select value={tag} onChange={change => chooseTag(change.target.value)}>
      {["div", "section", "p", "h2", "span", "a", "ul", "ol", "button", "label", "input", "textarea", "select", "table"].map(item => <option key={item}>{item}</option>)}
    </select></PropertyRow>
    <PropertyRow label={tr("insertPlace")}><select value={place} onChange={change => setPlace(change.target.value as Place)}>
      <option value="inside" disabled={!inside}>{tr("insertInside")}</option>
      <option value="before" disabled={!beside}>{tr("insertBefore")}</option>
      <option value="after" disabled={!beside}>{tr("insertAfter")}</option>
    </select></PropertyRow>
    <PropertyRow label={tr("insertText")}>{hasLines(tag)
      ? <textarea rows={4} value={text} onChange={change => setText(change.target.value)} />
      : <input value={text} onChange={change => setText(change.target.value)} />}</PropertyRow>
    {hasLines(tag) && <p className="ui-hint">{tr(tag === "table" ? "insertRowsHint" : "insertLinesHint")}</p>}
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
      name: tag, value: text, position: place,
      insertProps: name ? [{ name, value: typed }] : undefined,
      insertEvent: event && handler ? { name: event, handler } : undefined,
    })}>{tr("insert")}</button>
  </Section>;
}
