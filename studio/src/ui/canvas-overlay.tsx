import type { PointerEvent as ReactPointerEvent } from "react";
import { HANDLES, type Box, type Guide, type Handle } from "../canvas/geometry";
import "./ui.css";

/** One frame with eight handles around the selection. */
export function SelectionFrame({ box, scale, prefix, dataName, shared, onResize }: {
  box: Box; scale: number; prefix: "rs" | "yrf"; dataName: string; shared: boolean; onResize: (handle: Handle, event: ReactPointerEvent) => void;
}) {
  // On a thin object the handles sit outside it, so its middle still takes clicks.
  const thin = [box.width * scale < 24 && "ui-thin-x", box.height * scale < 24 && "ui-thin-y"].filter(Boolean).join(" ");
  return <div className={`${prefix}-handles ${shared ? "ui-shared-frame" : ""} ${thin}`} data-shared={shared || undefined}
    style={{ left: box.x * scale, top: box.y * scale, width: Math.max(4, box.width * scale), height: Math.max(4, box.height * scale) }}>
    {HANDLES.map((handle) => <span key={handle} className={`${prefix}-handle ${handle}`} {...{ [dataName]: handle }}
      onPointerDown={(event) => onResize(handle, event)} />)}
  </div>;
}

/** Alignment lines with the distance to the nearest aligned object. */
export function GuideLines({ guides, scale, unit }: { guides: Guide[]; scale: number; unit: string }) {
  return <>{guides.map((guide) => {
    const vertical = guide.axis === "x", start = guide.from * scale, length = Math.max(1, (guide.to - guide.from) * scale);
    return <div key={`${guide.axis}-${guide.at}`} className={`ui-guide ${vertical ? "vertical" : "horizontal"}`} aria-hidden="true"
      style={vertical ? { left: guide.at * scale, top: start, height: length } : { top: guide.at * scale, left: start, width: length }}>
      {guide.gap !== null && <span style={vertical ? { top: guide.gapAt * scale - start } : { left: guide.gapAt * scale - start }}>
        {Math.round(guide.gap * 10) / 10} {unit}</span>}
    </div>;
  })}</>;
}
