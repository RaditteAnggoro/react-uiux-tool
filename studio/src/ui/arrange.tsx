import type { AlignMode } from "../canvas/geometry";
import { IconButton, PropertyRow } from "./panel";

export type AlignTo = "selection" | "section" | "page";
export type ArrangeAction = { align: AlignMode } | { distribute: "x" | "y" };
export const ALIGN_TO: readonly AlignTo[] = ["selection", "section", "page"];

const ALIGN = [["left", "alignLeft", "align-left"], ["centerH", "alignCenterH", "align-center"], ["right", "alignRight", "align-right"],
  ["top", "alignTop", "align-top"], ["middleV", "alignMiddleV", "align-middle"], ["bottom", "alignBottom", "align-bottom"]] as const;
type Word = (typeof ALIGN)[number][1] | "alignTo" | "alignToSelection" | "alignToSection" | "alignToPage" | "alignObjects" |
  "pageHeightUnknown" | "distributeX" | "distributeY" | "sameBandRequired";

/** Align and distribute for both report editors. */
export function ArrangeControls({ word, count, apart: spansSections, fixed, pageHeight = false, alignTo: chosen, onAlignTo, onArrange }: {
  word: (key: Word) => string;
  count: number;
  /** The selection lies in more than one section. */
  apart: boolean;
  /** Nothing in the selection can move. */
  fixed: boolean;
  /** The page has a height of its own to align with. Report sections flow over the page instead. */
  pageHeight?: boolean;
  alignTo: AlignTo;
  onAlignTo: (value: AlignTo) => void;
  onArrange: (action: ArrangeAction) => void;
}) {
  const many = count > 1;
  // One object has nothing else in the selection to line up with.
  const alignTo = !many && chosen === "selection" ? "section" : chosen;
  /** Heights in different sections cannot be compared. Sideways the whole selection works. */
  const apart = spansSections && alignTo === "selection";
  const tooFew = count < (alignTo === "selection" ? 3 : 2);
  return <>
    <PropertyRow label={word("alignTo")}>
      <select value={alignTo} onChange={event => onAlignTo(event.target.value as AlignTo)}>
        {many && <option value="selection">{word("alignToSelection")}</option>}
        <option value="section">{word("alignToSection")}</option>
        <option value="page">{word("alignToPage")}</option>
      </select>
    </PropertyRow>
    <div className="ui-buttons" role="group" aria-label={word("alignObjects")}>
      {ALIGN.map(([mode, label, icon]) => {
        const vertical = mode === "top" || mode === "middleV" || mode === "bottom", noPage = alignTo === "page" && vertical && !pageHeight;
        return <IconButton key={mode} icon={icon} label={word(label)} disabled={fixed || apart && vertical || noPage}
          title={noPage ? word("pageHeightUnknown") : undefined} onClick={() => onArrange({ align: mode })} />;
      })}
      {many && <>
        <span className="gap" />
        <IconButton icon="distribute-x" label={word("distributeX")} disabled={fixed || tooFew} onClick={() => onArrange({ distribute: "x" })} />
        <IconButton icon="distribute-y" label={word("distributeY")} disabled={fixed || apart || tooFew || alignTo === "page" && !pageHeight} onClick={() => onArrange({ distribute: "y" })} />
      </>}
    </div>
    {apart && <p className="ui-hint">{word("sameBandRequired")}</p>}
  </>;
}
