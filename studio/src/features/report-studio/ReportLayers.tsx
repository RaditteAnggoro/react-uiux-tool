import type { MouseEvent } from "react";
import type { ReportDocumentV1, ReportElement } from "../../../../src/reports/core/types";
import type { ReportKey } from "./i18n";
import LayerTree from "../../ui/layer-tree";
import { IconButton } from "../../ui/panel";

const ICONS: Record<string, string> = {
  text: "text", field: "text-input", image: "assets", table: "table", barcode: "barcode", line: "line", rect: "box",
  pageNumber: "numbers", chart: "board", crosstab: "table",
};
export const elementIcon = (type: string) => ICONS[type] ?? "box";

/** What the object shows, so a row is recognisable without knowing its ID. */
export function elementCaption(element: ReportElement): string {
  const { props, bindings } = element;
  const value = [props.text, props.label, bindings?.path, props.alt, props.title, props.barcodeValue]
    .find(item => typeof item === "string" && item.trim());
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, 60) : element.type;
}

export default function ReportLayers({ document, tr, selectedIds, selectedBand, expanded, onExpand, onSelect, onSelectBand, onMoveBand, onMoveLayer, onMoveToEdge, onMenu }: {
  document: ReportDocumentV1;
  tr: (key: ReportKey) => string;
  selectedIds: string[];
  selectedBand: string | null;
  expanded: Set<string>;
  onExpand: (bandId: string, open: boolean) => void;
  onSelect: (ids: string[], bandId: string) => void;
  onSelectBand: (bandId: string) => void;
  onMoveBand: (bandId: string, direction: -1 | 1) => void;
  onMoveLayer: (bandId: string, elementId: string, direction: -1 | 1) => void;
  onMoveToEdge: (bandId: string, elementId: string, front: boolean) => void;
  onMenu: (event: MouseEvent, elementId: string, bandId: string) => void;
}) {
  const only = selectedIds.length === 1 ? selectedIds[0]! : null;
  const owner = only ? document.bands.find(band => band.elements.some(element => element.id === only)) : undefined;
  const at = owner?.elements.findIndex(element => element.id === only) ?? -1;
  const bandAt = document.bands.findIndex(band => band.id === selectedBand);
  const order = (label: ReportKey, icon: string, disabled: boolean, run: () => void) =>
    <IconButton icon={icon} label={tr(label)} disabled={disabled} onClick={run} />;
  return <LayerTree searchLabel={tr("searchLayers")} toggleLabel={tr("showSectionObjects")} selected={selectedIds} selectedGroup={selectedBand}
    expanded={expanded} onExpand={onExpand} onSelectGroup={onSelectBand} onMenu={onMenu}
    onSelect={(id, bandId, additive) =>
      onSelect(!additive ? [id] : selectedIds.includes(id) ? selectedIds.filter(item => item !== id) : [...selectedIds, id], bandId)}
    groups={document.bands.map(band => ({
      id: band.id, name: band.label || band.kind, meta: `${band.height} mm`,
      // The last object is drawn on top, so it comes first.
      items: [...band.elements].reverse().map(element => ({
        id: element.id, icon: elementIcon(element.type), caption: elementCaption(element), title: `${element.type} · ${element.id}`,
        locked: element.props.layoutLocked === true || element.props.contentLocked === true || element.props.deleteLocked === true,
        hidden: element.props.outputHidden === true,
      })),
    }))}
    tools={<div className="ui-buttons" role="group" aria-label={tr(selectedIds.length ? "objectOrder" : "sectionOrder")}>
      {selectedIds.length ? <>
        {order("bringFront", "to-front", !owner || at === owner.elements.length - 1, () => onMoveToEdge(owner!.id, only!, true))}
        {order("moveLayerUp", "forward", !owner || at === owner.elements.length - 1, () => onMoveLayer(owner!.id, only!, 1))}
        {order("moveLayerDown", "backward", !owner || at === 0, () => onMoveLayer(owner!.id, only!, -1))}
        {order("sendBack", "to-back", !owner || at === 0, () => onMoveToEdge(owner!.id, only!, false))}
      </> : <>
        {order("moveBandUp", "forward", bandAt <= 0, () => onMoveBand(selectedBand!, -1))}
        {order("moveBandDown", "backward", bandAt < 0 || bandAt === document.bands.length - 1, () => onMoveBand(selectedBand!, 1))}
      </>}
    </div>} />;
}
