import { useState } from "react";
import type { ReportElement } from "../../../../src/reports/core/types";
import { MAX_WRAP_DISTANCE, wrapDistance, wrapMode, wrapObstacle, WRAP_SIDES, type WrapMode } from "../../../../src/reports/core/text-wrap";
import { NumberField } from "../../ui/fields";
import { PropertyRow, read, Section, write } from "../../ui/panel";
import { WrapSelect } from "../../ui/wrap";
import type { ReportKey } from "./i18n";
import { elementCaption } from "./ReportLayers";
import { shared } from "./saved-styles";
import { imageOutline } from "./wrap-outline";

type Row = Record<string, unknown>;
const SIDE_WORDS = { both: "wrapSideBoth", left: "wrapSideLeft", right: "wrapSideRight", largest: "wrapSideLargest" } as const;
const DEFAULT = "uiux-wrap-default";

/** Text wrapping of new images, boxes and barcodes, as the user chose it. */
export function defaultWrap(): Row {
  try {
    const props = JSON.parse(read(DEFAULT) ?? "{}") as Row;
    const element = { type: "image", props } as unknown as ReportElement;
    if (wrapMode(element) === "front") return {};
    return { textWrap: wrapMode(element), wrapDistance: wrapDistance(element), ...((WRAP_SIDES as readonly unknown[]).includes(props.wrapSide) ? { wrapSide: props.wrapSide } : {}) };
  } catch { return {}; }
}

export default function WrapControls({ tr, elements, texts, editing, onEditing, onProps, onMessage }: {
  tr: (key: ReportKey) => string; elements: ReportElement[];
  /** Text objects of the same section, which the object can move along with. */
  texts: ReportElement[];
  editing: boolean; onEditing: (editing: boolean) => void; onProps: (patch: Row) => void; onMessage: (message: string) => void;
}) {
  const [saved, setSaved] = useState(false);
  const element = elements[0]!, one = elements.length === 1;
  const mode = shared(elements, wrapMode);
  const turned = elements.some((item) => wrapObstacle(item) === "rotated");
  const flowing = !!mode && mode !== "front" && mode !== "behind", outlined = mode === "tight" || mode === "through";
  const distances = [0, 1, 2, 3].map((index) => shared(elements, (item) => wrapDistance(item)[index]!));
  const reasons = {
    inline: tr("wrapInlineReason"),
    ...(turned ? Object.fromEntries((["square", "topBottom", "tight", "through"] as const).map((item) => [item, tr("wrapRotated")])) : {}),
  };
  const anchor = shared(elements, (item) => String(item.props.wrapAnchor ?? ""));
  const follow = () => void imageOutline(element).then((points) => {
    onMessage(points ? "" : tr("wrapNoOutline"));
    onProps({ wrapPoints: points ?? undefined });
  }, () => onMessage(tr("wrapNoOutline")));
  return <Section id="wrap" title={tr("wrapSection")}>
    <WrapSelect word={tr} value={mode} mixed={tr("mixed")} reasons={reasons}
      onChange={(textWrap) => { setSaved(false); onEditing(false); onProps({ textWrap: textWrap === "front" ? undefined : textWrap as WrapMode }); }} />
    {flowing && <>
      <p className="ui-hint">{tr("wrapHint")}</p>
      {mode !== "topBottom" && <PropertyRow label={tr("wrapSide")}>
        <select value={shared(elements, (item) => String(item.props.wrapSide ?? "both")) ?? ""} onChange={(event) => { setSaved(false); onProps({ wrapSide: event.target.value === "both" ? undefined : event.target.value }); }}>
          {shared(elements, (item) => String(item.props.wrapSide ?? "both")) === null && <option value="">{tr("mixed")}</option>}
          {WRAP_SIDES.map((side) => <option key={side} value={side}>{tr(SIDE_WORDS[side])}</option>)}
        </select>
      </PropertyRow>}
      <div role="group" aria-label={tr("wrapDistance")}>
        <h4 className="ui-subhead">{tr("wrapDistance")}</h4>
        <div className="ui-grid rs-margins">
          {([[0, "marginTop"], [2, "marginBottom"], ...(mode === "topBottom" ? [] : [[3, "left"], [1, "right"]] as const)] as ReadonlyArray<readonly [number, ReportKey]>).map(([index, label]) =>
            <NumberField key={index} label={tr(label)} min={0} max={MAX_WRAP_DISTANCE} value={distances[index]!} placeholder={tr("mixed")}
              onCommit={(value) => { setSaved(false); onProps({ wrapDistance: distances.map((distance, at) => at === index ? value : distance ?? wrapDistance(element)[at]!) }); }} />)}
        </div>
      </div>
      {outlined && one && <>
        <div className="ui-buttons">
          <button type="button" className="ui-button" aria-pressed={editing} onClick={() => onEditing(!editing)}>{tr("wrapEditPoints")}</button>
          {element.type === "image" && typeof element.props.src === "string" && element.props.src && <button type="button" className="ui-button" onClick={follow}>{tr("wrapFollowImage")}</button>}
          {element.props.wrapPoints !== undefined && <button type="button" className="ui-button" onClick={() => onProps({ wrapPoints: undefined })}>{tr("wrapResetPoints")}</button>}
        </div>
        {editing && <p className="ui-hint">{tr("wrapPointsHint")}</p>}
      </>}
    </>}
    {(texts.length > 0 || !!anchor) && <PropertyRow label={tr("wrapAnchor")}>
      <select value={anchor === null ? "" : texts.some((text) => text.id === anchor) ? anchor : ""} onChange={(event) => onProps({ wrapAnchor: event.target.value || undefined })}>
        <option value="">{anchor === null ? tr("mixed") : tr("wrapAnchorNone")}</option>
        {texts.map((text) => <option key={text.id} value={text.id}>{elementCaption(text)}</option>)}
      </select>
    </PropertyRow>}
    {mode && <button type="button" className="ui-button" onClick={() => {
      write(DEFAULT, JSON.stringify({ textWrap: mode, wrapSide: element.props.wrapSide, wrapDistance: wrapDistance(element) }));
      setSaved(true);
    }}>{tr("wrapDefault")}</button>}
    {saved && <p className="ui-hint" role="status">{tr("wrapDefaultSaved")}</p>}
  </Section>;
}
