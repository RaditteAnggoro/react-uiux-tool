import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ComponentInfo, JsxElement, PatchRequest } from "../../../../src/engine/types";
import type { Key } from "../../i18n";
import { NumberField, TextField } from "../../ui/fields";
import { Icon } from "../../ui/icons";
import { PropertyRow, Section } from "../../ui/panel";

type Kind = "string" | "number" | "boolean";
type Tr = (key: Key) => string;
type Edit = (operation: PatchRequest["operation"], extra: Partial<PatchRequest>) => void;
const HOST_PROPS = ["className", "title", "placeholder", "disabled", "aria-label"];
const NATIVE_EVENTS = [
  "onClick", "onDoubleClick", "onChange", "onInput", "onSubmit", "onFocus", "onBlur", "onKeyDown", "onKeyUp", "onMouseEnter",
  "onMouseLeave", "onPointerDown", "onPointerUp", "onDragStart", "onDragOver", "onDrop", "onScroll", "onLoad", "onError",
];
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;
const simple = (value: string | undefined) => value?.match(/^(string|number|boolean)$/)?.[1] as Kind | undefined;
const isHost = (element: JsxElement) => /^[a-z]/.test(element.tag);
const isStyle = (name: string) => name === "style" || name.startsWith("style.");

export function isWritablePropName(name: string): boolean {
  return /^[A-Za-z_][\w:-]*$/.test(name) && !/^on[A-Z]/.test(name) && !["dangerouslySetInnerHTML", "ref", "key", "style", "children"].includes(name);
}

/** Fixed values of the selected element, then any other property by name. */
export function PropsEditor({ element, definition, analyzedAt, canEdit, busy, pending, request, tr, evidence, onEdit, onRequestDone, onPicture }: {
  element: JsxElement;
  definition: ComponentInfo | undefined;
  analyzedAt: string;
  canEdit: boolean;
  busy: boolean;
  pending: Record<string, unknown>;
  /** A property another part of the panel asks to fill in. */
  request: string | null;
  tr: Tr;
  evidence: (value: string) => string;
  onEdit: Edit;
  onRequestDone: () => void;
  /** Opens the pictures of the project for an `img`. */
  onPicture: () => void;
}) {
  const contracts = definition?.props.filter(prop => isWritablePropName(prop.name)) ?? [];
  const contractOf = (name: string) => contracts.find(prop => prop.name === name);
  const instanceOf = (name: string) => element.props.find(prop => prop.name === name);
  const kindOf = (name: string): Kind => simple(contractOf(name)?.type) ?? simple(instanceOf(name)?.kind) ?? "string";
  const valueOf = (name: string) => String(instanceOf(name)?.value ?? contractOf(name)?.defaultValue ?? "");
  const [name, setName] = useState(""), [value, setValue] = useState(""), [kind, setKind] = useState<Kind>("string");
  const edited = useRef<{ id: string; dirty: boolean }>({ id: "", dirty: false });
  const nameField = useRef<HTMLInputElement>(null);
  const choose = (next: string) => { setName(next); setValue(valueOf(next)); setKind(kindOf(next)); };
  // Reset in the same commit as the selection, so typing cannot land before the reset.
  useLayoutEffect(() => {
    if (edited.current.id !== element.id) edited.current = { id: element.id, dirty: false };
    if (!edited.current.dirty) choose(isHost(element) ? "className" : "");
  }, [element.id, analyzedAt]);
  useEffect(() => {
    if (!request) return;
    edited.current.dirty = true;
    choose(request);
    onRequestDone();
    nameField.current?.focus();
  }, [request]);
  const change = <T,>(set: (value: T) => void) => (next: T) => { edited.current.dirty = true; set(next); };
  const contract = contractOf(name);
  const locked = instanceOf(name)?.editable === false;
  const typed = kind === "boolean" ? value === "true" : kind === "number" ? Number(value) : value;

  const fixed = element.props.filter(prop => !isStyle(prop.name));
  const rows = [
    ...fixed.filter(prop => prop.editable && isWritablePropName(prop.name)).map(prop => prop.name),
    ...contracts.filter(prop => !instanceOf(prop.name) && (prop.options?.length || simple(prop.type))).map(prop => prop.name),
  ];
  const others = fixed.filter(prop => !rows.includes(prop.name));
  const row = (item: string) => {
    const set = instanceOf(item), rule = contractOf(item), key = `prop:${item}`;
    const current = key in pending ? pending[key] : set?.value;
    const save = (next: string | number | boolean) => onEdit("prop", { name: item, value: next });
    const placeholder = rule?.defaultValue === undefined ? tr("notSet") : String(rule.defaultValue);
    if (rule?.options?.length) return <PropertyRow key={item} label={item}>
      <select value={current === undefined ? "" : String(current)} disabled={!canEdit} onChange={event => { if (event.target.value) save(event.target.value); }}>
        {(current === undefined || !rule.options.includes(String(current))) && <option value={current === undefined ? "" : String(current)}>{current === undefined ? placeholder : String(current)}</option>}
        {rule.options.map(option => <option key={option} value={option}>{option}</option>)}
      </select>
    </PropertyRow>;
    if (kindOf(item) === "boolean") return <label className="ui-check" key={item}>
      <input type="checkbox" checked={(current ?? rule?.defaultValue) === true || String(current ?? rule?.defaultValue) === "true"} disabled={!canEdit} onChange={event => save(event.target.checked)} />{item}
    </label>;
    if (kindOf(item) === "number") return <div className="ui-fields" key={item}>
      <NumberField label={item} value={current === undefined ? null : Number(current)} placeholder={placeholder} disabled={!canEdit} onCommit={save} />
    </div>;
    return <PropertyRow key={item} label={item}>
      <TextField value={current === undefined ? "" : String(current)} placeholder={placeholder} disabled={!canEdit} onCommit={save} />
    </PropertyRow>;
  };

  return <Section id="react-props" title={tr("props")}>
    {!rows.length && !others.length && <p className="ui-hint">{tr("noProps")}</p>}
    {element.tag === "img" && <button type="button" className="ui-button" disabled={busy || !canEdit} onClick={onPicture}>{tr("chooseProjectPicture")}</button>}
    {rows.map(row)}
    {others.map(prop => <div className="prop-row" key={prop.name}>
      <code>{prop.name}</code><span>{prop.expression || String(prop.value)}</span>
      {!prop.editable && <Icon name="lock" size={12} />}
      {!prop.editable && prop.reason && <small>{evidence(prop.reason)}</small>}
    </div>)}
    <h4 className="ui-subhead">{tr("otherProperty")}</h4>
    <PropertyRow label={tr("propName")}>
      <input ref={nameField} value={name} list="prop-names" disabled={!canEdit} onChange={event => { edited.current.dirty = true; choose(event.target.value); }} />
    </PropertyRow>
    <datalist id="prop-names">
      {[...new Set([...(isHost(element) ? HOST_PROPS : []), ...contracts.map(prop => prop.name), ...rows])].map(option => <option key={option} value={option} />)}
    </datalist>
    <PropertyRow label={tr("valueType")}>
      <select value={kind} disabled={!canEdit || locked || !!contract?.options} onChange={event => change(setKind)(event.target.value as Kind)}>
        <option value="string">string</option><option value="number">number</option><option value="boolean">boolean</option>
      </select>
    </PropertyRow>
    <PropertyRow label={tr("propValue")}>
      {contract?.options?.length || kind === "boolean"
        ? <select value={contract?.options?.length ? value : value || "false"} disabled={!canEdit || locked} onChange={event => change(setValue)(event.target.value)}>
            {contract?.options?.length
              ? <>{!contract.options.includes(value) && <option value={value}>{value || "—"}</option>}{contract.options.map(option => <option key={option} value={option}>{option}</option>)}</>
              : <><option value="false">false</option><option value="true">true</option></>}
          </select>
        : <input type={kind === "number" ? "number" : "text"} value={value} disabled={!canEdit || locked} onChange={event => change(setValue)(event.target.value)} />}
    </PropertyRow>
    {locked && <p className="ui-hint"><strong>{tr("valueLockedTitle")}</strong> {tr("valueLockedHint")}</p>}
    {name && !isWritablePropName(name) && <p className="ui-hint">{tr("unsupportedPropName")}</p>}
    <button type="button" className="ui-button"
      disabled={busy || !canEdit || locked || !isWritablePropName(name) || (kind === "number" && !Number.isFinite(Number(value)))}
      onClick={() => { edited.current.dirty = false; onEdit("prop", { name, value: typed }); }}>{tr("stage")}</button>
  </Section>;
}

/** Binds declared events to functions the owning component already has. */
export function EventEditor({ element, definition, callables, analyzedAt, canEdit, busy, tr, onEdit }: {
  element: JsxElement;
  definition: ComponentInfo | undefined;
  callables: readonly string[];
  analyzedAt: string;
  canEdit: boolean;
  busy: boolean;
  tr: Tr;
  onEdit: Edit;
}) {
  const [name, setName] = useState(""), [handler, setHandler] = useState("");
  const bound = (event: string) => {
    const expression = element.events.find(item => item.name === event)?.expression;
    return expression && IDENTIFIER.test(expression) ? expression : "";
  };
  const choose = (next: string) => { setName(next); setHandler(bound(next)); };
  useLayoutEffect(() => {
    choose(element.events[0]?.name ?? definition?.events[0] ?? (isHost(element) ? "onClick" : ""));
  }, [element.id, analyzedAt]);
  const available = [...new Set([...element.events.map(event => event.name), ...(definition?.events ?? []), ...(isHost(element) ? NATIVE_EVENTS : [])])];
  const allowed = canEdit && !busy && element.operations.includes("event");
  return <Section id="react-events" title={tr("events")}>
    {element.events.length
      ? element.events.map(event => <div className="prop-row" key={event.name}><code>{event.name}</code><span>{event.expression}</span></div>)
      : <p className="ui-hint">{tr("noEvents")}</p>}
    <PropertyRow label={tr("eventName")}>
      <select value={name} disabled={!canEdit || !available.length} onChange={event => choose(event.target.value)}>
        {!available.length && <option value="">—</option>}
        {available.map(event => <option key={event} value={event}>{event}</option>)}
      </select>
    </PropertyRow>
    <PropertyRow label={tr("eventHandler")}>
      <input value={handler} list="event-handler-names" placeholder="handleChange" disabled={!canEdit} onChange={event => setHandler(event.target.value)} />
    </PropertyRow>
    <datalist id="event-handler-names">{callables.map(item => <option key={item} value={item} />)}</datalist>
    <p className="ui-hint">{tr(callables.length ? "eventContractHint" : "noCallables")}</p>
    <div className="ui-actions">
      <button type="button" className="ui-button" disabled={!allowed || !name || !handler} onClick={() => onEdit("event", { name, value: handler })}>{tr("saveEvent")}</button>
      <button type="button" className="ui-button" disabled={!allowed || !bound(name)} onClick={() => onEdit("remove-event", { name })}>{tr("removeEvent")}</button>
    </div>
  </Section>;
}
