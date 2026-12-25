import type { JsxElement, PatchRequest } from "../../../../src/engine/types";
import type { Key } from "../../i18n";

type NewElement = {
  /** What a drag carries. It is the tag, except for elements that differ in a property only. */
  id: string;
  tag: string;
  label: Key;
  icon: string;
  /** First text. A list or choice takes one item for each line, a table one row, with | between its cells. */
  text?: string;
  props?: NonNullable<PatchRequest["insertProps"]>;
};
const element = (tag: string, label: Key, icon: string, more: Partial<NewElement> = {}): NewElement => ({ id: tag, tag, label, icon, ...more });

export const NEW_ELEMENTS: ReadonlyArray<{ id: string; title: Key; items: readonly NewElement[] }> = [
  { id: "react-basic", title: "primitives", items: [
    element("div", "visualContainer", "container"),
    element("section", "visualSection", "section"),
    element("h2", "visualHeading", "heading"),
    element("p", "visualParagraph", "paragraph", { text: "New paragraph" }),
    element("a", "visualLink", "link", { text: "New link", props: [{ name: "href", value: "#" }] }),
    element("ul", "visualList", "bullets", { text: "First item\nSecond item\nThird item" }),
    element("img", "visualImage", "assets"),
  ] },
  { id: "react-forms", title: "formElements", items: [
    element("button", "visualButton", "button-control", { text: "New button" }),
    element("label", "visualLabel", "label", { text: "New label" }),
    element("input", "visualTextInput", "text-input"),
    element("textarea", "visualTextArea", "text-area", { props: [{ name: "rows", value: 3 }] }),
    element("select", "visualSelect", "combo", { text: "First option\nSecond option" }),
    element("input", "visualCheckbox", "checkbox", { id: "checkbox", text: "New checkbox", props: [{ name: "type", value: "checkbox" }] }),
    element("table", "visualTable", "table", { text: "Column 1 | Column 2 | Column 3\nValue | Value | Value\nValue | Value | Value" }),
  ] },
];
export const newElement = (id: string): NewElement | undefined => NEW_ELEMENTS.flatMap((group) => group.items).find((item) => item.id === id);
/** Whether the first text of an element has a line for each item. */
export const hasLines = (tag: string) => ["ul", "ol", "select", "table"].includes(tag);

/** Elements whose content has a fixed shape. A new element goes into one of their cells or items, or next to them. */
const FIXED_SHAPE = new Set(["table", "thead", "tbody", "tfoot", "tr", "colgroup", "ul", "ol", "dl", "select", "optgroup", "option", "textarea", "svg", "picture"]);
export const takesNew = (target: JsxElement | null | undefined): target is JsxElement => !!target && target.operations.includes("insert") && !FIXED_SHAPE.has(target.tag);

const ticks = (type: unknown) => type === "checkbox" || type === "radio";
/** The class that every element of this kind in the file has, so that a new one looks like them. A picture has its own. */
export function usualClass(elements: readonly JsxElement[], file: string, item: NewElement): string | undefined {
  if (item.tag === "img") return undefined;
  const valueOf = (usage: JsxElement, name: string) => usage.props.find((prop) => prop.name === name)?.value;
  const ticked = ticks(item.props?.find((prop) => prop.name === "type")?.value);
  const names = new Set(elements
    .filter((usage) => usage.tag === item.tag && usage.source.file === file && !usage.dynamic && ticks(valueOf(usage, "type")) === ticked)
    .flatMap((usage) => usage.props.filter((prop) => prop.name === "className" && prop.kind === "string" && typeof prop.value === "string").map((prop) => prop.value as string)));
  return names.size === 1 ? [...names][0] : undefined;
}
