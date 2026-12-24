import type { WrapChoice } from "../../ui/wrap";

export type StyleValue = string | number;
export type Styles = Array<[name: string, value: StyleValue]>;
type Read = (name: string) => StyleValue | null | undefined;

/** The wrap choice that the element's own styles describe. `null` when the selected objects differ. */
export function wrapChoice(read: Read): WrapChoice | null | undefined {
  const [float, outline, layer, clear, display] = ["float", "shapeOutside", "zIndex", "clear", "display"].map(read);
  if ([float, outline, layer, clear].includes(null)) return null;
  if (float === "left" || float === "right") return /^(?:url|polygon|circle|ellipse|inset)\(/.test(String(outline ?? "")) ? "tight" : "square";
  if (layer !== undefined && Number(layer)) return Number(layer) < 0 ? "behind" : "front";
  if (clear === "both" && display === "block") return "topBottom";
  if (display === "inline-block") return "inline";
  return undefined;
}

/** The address of an image as `url()`, when it is plain text in source. */
export function outlineUrl(src: unknown): string | null {
  return typeof src === "string" && /^(?:https?:\/\/|(?![a-z][\w+.-]*:))[^\s"'()\\]+$/i.test(src) && src.length <= 1000 ? `url("${src}")` : null;
}

/** All styles of one choice. Styles of the earlier choice are taken back, and other styles stay. */
export function wrapStyles(choice: WrapChoice, read: Read, outline: string | null, positioned = false): Styles {
  const float = read("float") === "right" ? "right" : "left";
  const gap = float === "left" ? "marginRight" : "marginLeft";
  const room: Styles = read(gap) === undefined ? [[gap, 16]] : [];
  const choices: Record<WrapChoice, Styles> = {
    square: [["float", float], ["shapeOutside", "margin-box"], ...room],
    tight: [["float", float], ["shapeOutside", outline ?? "margin-box"], ["shapeMargin", 8], ...room],
    topBottom: [["display", "block"], ["clear", "both"]],
    // An absolute or fixed object already has a layer of its own.
    behind: [...(positioned ? [] : [["position", "relative"]] satisfies Styles), ["zIndex", -1]],
    front: [...(positioned ? [] : [["position", "relative"]] satisfies Styles), ["zIndex", 1]],
    inline: [["display", "inline-block"], ["verticalAlign", "middle"]],
    through: [],
  };
  const next = choices[choice];
  const reset: Styles = [["float", "none"], ["clear", "none"], ["shapeOutside", "none"], ["shapeMargin", 0], ["verticalAlign", "baseline"],
    ["zIndex", "auto"], ...(read("position") === "relative" && read("zIndex") !== undefined ? [["position", "static"]] satisfies Styles : [])];
  return [...next, ...reset.filter(([name, value]) => !next.some(([own]) => own === name) && read(name) !== undefined && read(name) !== value)];
}
