import { useState, type PointerEvent as ReactPointerEvent } from "react";
import { MAX_WRAP_POINTS, wrapPoints } from "../../../../src/reports/core/text-wrap";
import type { ReportElement } from "../../../../src/reports/core/types";
import type { ReportKey } from "./i18n";
import type { Point } from "./wrap-outline";

/** Between points that are closer than this many pixels, a button to add one would cover them. */
const ROOM_FOR_ADD = 30;
const within = (value: number) => Math.round(Math.max(0, Math.min(1, value)) * 1000) / 1000;

/** The outline that text follows, with points to drag. Nothing is saved until a point is released. */
export default function WrapPoints({ element, scale, tr, onChange }: { element: ReportElement; scale: number; tr: (key: ReportKey) => string; onChange: (points: Point[]) => void }) {
  const [draft, setDraft] = useState<Point[] | null>(null);
  const points = draft ?? wrapPoints(element);
  const { x, y, width, height } = element.box;
  const start = (index: number, event: ReactPointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.button !== 0) return;
    const target = event.currentTarget as HTMLElement, from = [event.clientX, event.clientY] as const, origin = points[index]!;
    let next: Point[] | null = null;
    target.focus({ preventScroll: true });
    target.setPointerCapture(event.pointerId);
    const move = (moved: PointerEvent) => {
      next = points.map((point, at) => at === index ? [within(origin[0] + (moved.clientX - from[0]) / scale / width), within(origin[1] + (moved.clientY - from[1]) / scale / height)] : point);
      setDraft(next);
    };
    const stop = () => {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", up);
      target.removeEventListener("pointercancel", stop);
      setDraft(null);
    };
    const up = () => { stop(); if (next) onChange(next); };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", up);
    target.addEventListener("pointercancel", stop);
  };
  return <div className="rs-outline" role="group" aria-label={tr("wrapEditPoints")} style={{ left: x * scale, top: y * scale, width: width * scale, height: height * scale }}
    onMouseDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}>
    <svg width="100%" height="100%" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
      <polygon points={points.map((point) => point.join(",")).join(" ")} vectorEffect="non-scaling-stroke" />
    </svg>
    {points.map((point, index) => {
      const after = points[(index + 1) % points.length]!, middle: Point = [within((point[0] + after[0]) / 2), within((point[1] + after[1]) / 2)];
      return <span key={index}>
        <button type="button" className="rs-outline-point" aria-label={tr("wrapPoint").replace("{number}", String(index + 1))} style={{ left: `${point[0] * 100}%`, top: `${point[1] * 100}%` }}
          onPointerDown={(event) => start(index, event)}
          onKeyDown={(event) => {
            const step = event.shiftKey ? 0.05 : 0.01;
            const move = ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] } as Record<string, Point>)[event.key];
            const remove = event.key === "Delete" || event.key === "Backspace";
            if (!move && !remove) return;
            event.preventDefault();
            event.stopPropagation();
            if (move) onChange(points.map((item, at) => at === index ? [within(item[0] + move[0]), within(item[1] + move[1])] : item));
            else if (points.length > 3) onChange(points.filter((_, at) => at !== index));
          }} />
        {points.length < MAX_WRAP_POINTS && Math.hypot((after[0] - point[0]) * width, (after[1] - point[1]) * height) * scale >= ROOM_FOR_ADD && <button type="button" className="rs-outline-add" tabIndex={-1} aria-label={tr("wrapAddPoint").replace("{number}", String(index + 1))}
          style={{ left: `${middle[0] * 100}%`, top: `${middle[1] * 100}%` }} onPointerDown={(event) => event.stopPropagation()}
          onClick={() => onChange([...points.slice(0, index + 1), middle, ...points.slice(index + 1)])}>+</button>}
      </span>;
    })}
  </div>;
}
