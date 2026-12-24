import { imagePosition } from "../../../../src/reports/core/image-position";
import type { ReportElement } from "../../../../src/reports/core/types";

export type Point = [x: number, y: number];
const ROWS = 14, CELLS = 6, MAX_CELLS = 320, VISIBLE = 24;
const share = (value: number) => Math.round(value * 1000) / 1000;

/** The outline of the visible pixels as shares of the picture, in rows that enclose every pixel. `null` when nothing is transparent. */
export function outlineOf(alpha: (x: number, y: number) => number, width: number, height: number): Point[] | null {
  const rows: Array<[number, number] | null> = [];
  for (let row = 0; row < ROWS; row += 1) {
    let from = width, to = 0;
    for (let y = Math.floor(row * height / ROWS); y < Math.ceil((row + 1) * height / ROWS); y += 1)
      for (let x = 0; x < width; x += 1) if (alpha(x, y) > VISIBLE) { from = Math.min(from, x); to = Math.max(to, x + 1); }
    rows.push(to > from ? [from / width, to / width] : null);
  }
  const first = rows.findIndex(Boolean), last = rows.length - 1 - [...rows].reverse().findIndex(Boolean);
  if (first < 0) return null;
  // An empty row inside the picture keeps the shape of the row above it.
  const filled = rows.slice(first, last + 1).reduce<Array<[number, number]>>((list, row) => [...list, row ?? list.at(-1)!], []);
  if (first === 0 && last === ROWS - 1 && filled.every(([from, to]) => from === 0 && to === 1)) return null;
  const side = (at: 0 | 1) => filled.flatMap((row, index): Point[] => [[row[at], (first + index) / ROWS], [row[at], (first + index + 1) / ROWS]]);
  const points = [...side(1), ...side(0).reverse()];
  return points.filter((point, index) => {
    const before = points.at(index - 1)!, after = points[(index + 1) % points.length]!;
    return !(before[0] === point[0] && point[0] === after[0]) && !(before[0] === point[0] && before[1] === point[1]);
  }).map(([x, y]) => [share(x), share(y)]);
}

/** Reads the outline of an image object, placed in its box in the way that it prints. */
export async function imageOutline(element: ReportElement): Promise<Point[] | null> {
  const image = new Image();
  image.src = String(element.props.src ?? "");
  await image.decode();
  const { width, height } = element.box, canvas = document.createElement("canvas");
  // One limit for both sides, so that the picture keeps its proportions.
  const cells = Math.min(CELLS, MAX_CELLS / Math.max(width, height));
  canvas.width = Math.max(ROWS, Math.round(width * cells));
  canvas.height = Math.max(ROWS, Math.round(height * cells));
  const brush = canvas.getContext("2d", { willReadFrequently: true });
  if (!brush || !image.naturalWidth) return null;
  const fit = element.props.fit === "cover" ? Math.max : Math.min;
  // Placed in mm. A very narrow box has more cells across than its share, which the scale corrects.
  brush.scale(canvas.width / width, canvas.height / height);
  const scale = fit(width / image.naturalWidth, height / image.naturalHeight);
  const drawn = [image.naturalWidth * scale, image.naturalHeight * scale] as const;
  brush.drawImage(image, (width - drawn[0]) * imagePosition(element.props.positionX) / 100, (height - drawn[1]) * imagePosition(element.props.positionY) / 100, ...drawn);
  const { data } = brush.getImageData(0, 0, canvas.width, canvas.height);
  return outlineOf((x, y) => data[(y * canvas.width + x) * 4 + 3]!, canvas.width, canvas.height);
}
