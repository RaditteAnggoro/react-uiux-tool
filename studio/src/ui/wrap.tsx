import type { CanvasWord } from "./canvas-text";
import { PropertyRow } from "./panel";

/** The choices of Word's Layout Options menu. An editor lists the ones it can write; the others stay visible with a reason. */
export const WRAP_CHOICES = [
  ["front", "wrapFront"], ["behind", "wrapBehind"], ["square", "wrapSquare"], ["topBottom", "wrapTopBottom"],
  ["tight", "wrapTight"], ["through", "wrapThrough"], ["inline", "wrapInline"],
] as const satisfies ReadonlyArray<readonly [string, CanvasWord]>;
export type WrapChoice = (typeof WRAP_CHOICES)[number][0];

export function WrapSelect({ word, value, reasons, mixed, disabled, onChange }: {
  word: (key: CanvasWord) => string;
  /** `null` when the selected objects differ, `undefined` when none is set. */
  value: WrapChoice | null | undefined;
  /** Why a choice is not available here. */
  reasons: Partial<Record<WrapChoice, string>>;
  mixed: string; disabled?: boolean; onChange: (value: WrapChoice) => void;
}) {
  const shown = [...new Set(Object.values(reasons))];
  return <>
    <PropertyRow label={word("wrapMode")}>
      <select value={value ?? ""} disabled={disabled} onChange={(event) => { if (event.target.value) onChange(event.target.value as WrapChoice); }}>
        {!value && <option value="">{value === null ? mixed : word("wrapNotSet")}</option>}
        {WRAP_CHOICES.map(([mode, label]) => <option key={mode} value={mode} disabled={!!reasons[mode]}>{word(label)}</option>)}
      </select>
    </PropertyRow>
    {!disabled && shown.map((reason) => <p key={reason} className="ui-hint">
      {WRAP_CHOICES.filter(([mode]) => reasons[mode] === reason).map(([, label]) => word(label)).join(", ")}: {reason}</p>)}
  </>;
}
