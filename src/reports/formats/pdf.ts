import { reportCondition } from "../core/conditions.js";
import { withParameterDefaults } from "../core/parameters.js";
import { imagePosition } from "../core/image-position.js";
import { formatReportDate, tableCellText, tableColumnWidths, tableHeaderGroups, tableHeaderMatrix, tableHeaderTextColor } from "../core/table.js";
import { resolvePath } from "../core/data.js";
import type { ReportDocumentV1, ReportElement } from "../core/types.js";
import { paginateReport, type PlacedBand } from "../core/pagination.js";
import { pageNumberText } from "../core/print-layout.js";
import { helveticaWidth } from "./pdf-font.js";
import { evaluateExpression } from "../core/expressions.js";
import { toDecimalString } from "../core/decimal.js";
import { decodePdfImage, type PdfImageData } from "./pdf-image.js";
import { CHART_PALETTE, reportChartOptions } from "../renderers/chart.js";
import { summarizeCrosstab } from "../core/crosstab.js";
import { reportBarcode } from "../core/barcode.js";
import { lineStroke } from "../core/line.js";
import { brokenText, drawOrder, wrappedText } from "../core/text-wrap.js";

const MM = 72 / 25.4;
type PdfContent = string[] & { unsupportedCharacters: number; clippedCells: number; limitedGraphics: number };
type PdfDiagnostics = { unsupportedCharacters: number; unsupportedImages?: number; clippedCells?: number; limitedGraphics?: number };

// PDF WinAnsi uses the Windows-1252 printable characters in positions 0x80–0x9f.
const WIN_ANSI_EXTRAS = new Map([
  "€", "", "‚", "ƒ", "„", "…", "†", "‡", "ˆ", "‰", "Š", "‹", "Œ", "", "Ž", "",
  "", "‘", "’", "“", "”", "•", "–", "—", "˜", "™", "š", "›", "œ", "", "ž", "Ÿ",
].flatMap((glyph, offset) => glyph ? [[glyph, String.fromCharCode(0x80 + offset)] as const] : []));

function escapePdfText(value: string, diagnostics: PdfContent): string {
  let result = "";
  for (const character of value) {
    const code = character.codePointAt(0)!;
    const encoded = code >= 0x20 && code <= 0x7e || code >= 0xa0 && code <= 0xff
      ? character : WIN_ANSI_EXTRAS.get(character);
    if (encoded === undefined) diagnostics.unsupportedCharacters++;
    result += encoded === "\\" || encoded === "(" || encoded === ")" ? "\\" + encoded : encoded ?? "?";
  }
  return result;
}

function textLine(state: PdfContent, x: number, y: number, value: string, size: number, bold = false): void {
  if (!value) return;
  state.push(
    `BT ${bold ? "/F2" : "/F1"} ${size} Tf ${(x * MM).toFixed(2)} ${(y * MM).toFixed(2)} Td (${escapePdfText(value, state)}) Tj ET`,
  );
}

const LABEL_SIZE = 6.5;
const LABEL_COLOR = "0.420 0.447 0.502";
const LINE_HEIGHT = 1.2;
const textWidthMm = (value: string, size: number, bold = false) => helveticaWidth(value, size, bold) / MM;

/** Draw one line inside an element box. `top` is the top of the line, not its baseline. */
function boxLine(content: PdfContent, element: ReportElement, x: number, top: number, value: string, size: number, bold: boolean): void {
  const space = element.box.width - textWidthMm(value, size, bold);
  const { align } = element.props;
  const offset = align === "right" ? space : align === "center" ? space / 2 : 0;
  textLine(content, x + Math.max(0, offset), top - size / MM, value, size, bold);
}

const points = (mm: number) => (mm * MM).toFixed(2);
const boxPath = (x: number, y: number, width: number, height: number) =>
  `${points(x)} ${points(y)} ${points(width)} ${points(height)} re`;
const rgb = (hex: string) => [1, 3, 5].map(index => (parseInt(hex.slice(index, index + 2), 16) / 255).toFixed(3)).join(" ");

function drawChart(content: PdfContent, element: ReportElement, data: Record<string, unknown>, x: number, y: number) {
  const { width, height } = element.box;
  if (width < 6 || height < 6) { content.limitedGraphics++; return; }
  const chart = reportChartOptions(element, data);
  const series = chart.series.slice(0, 12).map(entry => entry.values.slice(0, 40));
  const categories = Math.max(chart.labels.length, ...chart.series.map(entry => entry.values.length));
  if (chart.series.length > 12 || categories > 40) content.limitedGraphics++;
  const count = Math.min(categories, 40);
  const top = chart.title ? y - 5 : y - 1;
  const bottom = y - height + 5;
  if (count && top <= bottom) content.limitedGraphics++;
  content.push(`q ${boxPath(x, y - height, width, height)} W n`);
  if (chart.title) textLine(content, x + 1, y - 3.2, chart.title, 8, true);
  if (chart.type === "pie") {
    const values = (series[0] ?? []).map(value => Math.max(0, value));
    const total = values.reduce((sum, value) => sum + value, 0);
    const radius = Math.max(0, Math.min(width, top - bottom) / 2 - 1);
    const cx = x + width / 2, cy = (top + bottom) / 2;
    let angle = Math.PI / 2;
    for (const [index, value] of values.entries()) {
      if (value === 0 || !total || !radius) continue;
      const sweep = value / total * Math.PI * 2;
      const steps = Math.max(2, Math.ceil(sweep * 10));
      const path = Array.from({ length: steps + 1 }, (_, step) => {
        const at = angle - sweep * step / steps;
        return `${points(cx + radius * Math.cos(at))} ${points(cy + radius * Math.sin(at))} l`;
      }).join(" ");
      content.push(`q ${rgb(CHART_PALETTE[index % CHART_PALETTE.length]!)} rg ${points(cx)} ${points(cy)} m ${path} h f Q`);
      angle -= sweep;
    }
  } else if (count && top > bottom) {
    const values = series.flat();
    const maximum = Math.max(1, ...values);
    const minimum = Math.min(0, ...values);
    const valueY = (value: number) => bottom + (top - bottom) * (value - minimum) / (maximum - minimum);
    const zero = valueY(0);
    const slot = (width - 2) / count;
    content.push(`q 0.55 G 0.3 w ${points(x + 1)} ${points(zero)} m ${points(x + width - 1)} ${points(zero)} l S Q`);
    for (const [index, entries] of series.entries()) {
      const color = rgb(CHART_PALETTE[index % CHART_PALETTE.length]!);
      if (chart.type === "line") {
        const path = entries.map((value, i) =>
          `${points(x + 1 + (i + 0.5) * slot)} ${points(valueY(value))} ${i === 0 ? "m" : "l"}`).join(" ");
        if (entries.length > 1) content.push(`q ${color} RG 1 w ${path} S Q`);
        entries.forEach((value, i) => content.push(`q ${color} rg ${boxPath(x + 0.7 + (i + 0.5) * slot, valueY(value) - 0.3, 0.6, 0.6)} f Q`));
      } else {
        const barWidth = slot * 0.75 / Math.max(1, series.length);
        entries.forEach((value, i) => {
          const scaled = valueY(value);
          content.push(`q ${color} rg ${boxPath(x + 1 + (i + 0.125) * slot + index * barWidth, Math.min(scaled, zero), barWidth, Math.abs(scaled - zero))} f Q`);
        });
      }
    }
    const interval = Math.max(1, Math.ceil(10 / slot));
    chart.labels.slice(0, count).forEach((label, index) => {
      if (index % interval === 0) textLine(content, x + 1 + slot * index, y - height + 1.3, label, 6);
    });
  }
  content.push("Q");
}

function drawCrosstab(content: PdfContent, element: ReportElement, document: ReportDocumentV1, data: Record<string, unknown>, x: number, y: number) {
  const matrix = summarizeCrosstab(element, data, document.locale);
  const rows = [matrix.header, ...matrix.rows, matrix.footer];
  const width = element.box.width / matrix.header.length;
  const height = element.box.height / rows.length;
  if (matrix.limited) content.limitedGraphics++;
  if (width < 2 || height < 2) { content.limitedGraphics++; return; }
  const size = Math.min(9, Math.max(4, (height - 0.8) * MM));
  rows.forEach((cells, row) => {
    cells.forEach((value, column) => {
      const left = x + column * width, bottom = y - (row + 1) * height;
      const box = boxPath(left, bottom, width, height);
      const heading = row === 0 || row === rows.length - 1;
      if (heading) content.push(`q 0.92 g ${box} f Q`);
      content.push(`q 0.7 G 0.35 w ${box} S Q`);
      content.push(`q ${box} W n`);
      if (textWidthMm(value, size, heading) > width - 1.5) content.clippedCells++;
      textLine(content, left + 0.7, bottom + (height - size / MM) / 2 + 0.4, value, size, heading);
      content.push("Q");
    });
  });
}

function fieldText(
  document: ReportDocumentV1,
  element: ReportElement,
  data: Record<string, unknown>,
  scopeRows: unknown[] | undefined,
  page: number,
  totalPages: number,
): string {
  if (typeof element.props.expression === "string" && element.props.expression.trim()) {
    const result = evaluateExpression(element.props.expression, {
      datasets: { ...data, group: scopeRows ?? [] },
      locale: document.locale,
      page,
      totalPages,
    });
    if (!result.ok) return `#${result.error}`;
    const value = result.value;
    if (value === null) return "";
    if (typeof value === "object") {
      return tableCellText(toDecimalString(value), { format: "decimal", decimals: 2 }, document.locale);
    }
    return String(value);
  }
  const path = typeof element.bindings?.path === "string" ? element.bindings.path : "";
  const [dataset, ...rest] = path.split(".");
  const root = data[dataset ?? ""];
  const value = Array.isArray(root)
    ? root[0] && typeof root[0] === "object"
      ? resolvePath(root[0], rest.join("."))
      : ""
    : root && typeof root === "object"
      ? resolvePath(root, rest.join("."))
      : "";
  if (element.props.format === "currency" || element.props.format === "decimal") {
    return tableCellText(value, { format: element.props.format, decimals: element.props.decimals }, document.locale);
  }
  if (value === undefined || value === null || value === "") return "";
  return element.props.format === "date" ? formatReportDate(value, document.locale) : String(value);
}

function drawBand(
  document: ReportDocumentV1,
  placed: PlacedBand,
  data: Record<string, unknown>,
  pageNumber: number,
  totalPages: number,
  bodyTop: number,
  content: PdfContent,
  images: Map<string, { name: string; data: PdfImageData }>,
): void {
  const bandY = bodyTop - placed.y;
  const scoped = placed.scopeRows ? { ...data, group: placed.scopeRows } : data;
  const section = placed.band.elements.filter(element => !reportCondition(element, scoped).hidden);
  for (const source of drawOrder(placed.band.elements)) {
    const original = placed.textFragment !== undefined && source.type === "text" ? { ...source, props: { ...source.props, text: placed.textFragment }, box: { ...source.box, height: Math.max(0, placed.height - source.box.y) } } : source;
    const condition = reportCondition(original, scoped);
    if (condition.hidden) continue;
    const element = condition.color || condition.background ? { ...original, props: { ...original.props, ...(condition.color ? { color: condition.color } : {}), ...(condition.background ? { background: condition.background } : {}) } } : original;
    const x = document.page.margins.left + element.box.x;
    const y = bandY - element.box.y;
    const size = Number(element.props.fontSize ?? 9);
    const bold = Number(element.props.fontWeight ?? 400) >= 600;
    const degrees = typeof element.props.rotation === "number" && Number.isFinite(element.props.rotation)
      ? element.props.rotation % 360 : 0;
    if (degrees) {
      // PDF's vertical axis points up, so its angle has the opposite sign to CSS.
      const angle = -degrees * Math.PI / 180;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const cx = x + element.box.width / 2, cy = y - element.box.height / 2;
      const dx = cx * (1 - cos) + cy * sin, dy = cy * (1 - cos) - cx * sin;
      content.push(`q ${cos.toFixed(7)} ${sin.toFixed(7)} ${(-sin).toFixed(7)} ${cos.toFixed(7)} ${points(dx)} ${points(dy)} cm`);
    }
    if (element.type === "text" || element.type === "field" || element.type === "pageNumber") {
      const rgb = (value: unknown) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)
        ? [1, 3, 5].map((index) => (parseInt(value.slice(index, index + 2), 16) / 255).toFixed(3)).join(" ") : null;
      const fill = rgb(element.props.background);
      const border = rgb(element.props.borderColor) ?? "0.796 0.835 0.882";
      const width = Number(element.props.borderWidth ?? 0);
      const rect = `${(x * MM).toFixed(2)} ${((y - element.box.height) * MM).toFixed(2)} ${(element.box.width * MM).toFixed(2)} ${(element.box.height * MM).toFixed(2)} re`;
      if (fill) content.push(`q ${fill} rg ${rect} f Q`);
      if (Number.isFinite(width) && width > 0) content.push(`q ${border} RG ${(width * MM).toFixed(2)} w ${rect} S Q`);
    }
    if (element.type === "image") {
      const image = typeof element.props.src === "string" ? images.get(element.props.src) : undefined;
      if (image && element.box.width > 0 && element.box.height > 0) {
        const boxWidth = element.box.width * MM, boxHeight = element.box.height * MM;
        const scale = element.props.fit === "cover" ? Math.max(boxWidth / image.data.width, boxHeight / image.data.height) : Math.min(boxWidth / image.data.width, boxHeight / image.data.height);
        const width = image.data.width * scale, height = image.data.height * scale;
        const left = x * MM, bottom = (y - element.box.height) * MM;
        const color = (value: unknown) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)
          ? [1, 3, 5].map((offset) => (parseInt(value.slice(offset, offset + 2), 16) / 255).toFixed(3)).join(" ") : null;
        const background = color(element.props.background);
        if (background) content.push(`q ${background} rg ${left.toFixed(2)} ${bottom.toFixed(2)} ${boxWidth.toFixed(2)} ${boxHeight.toFixed(2)} re f Q`);
        const positionX = imagePosition(element.props.positionX) / 100;
        const positionY = imagePosition(element.props.positionY) / 100;
        content.push(`q ${left.toFixed(2)} ${bottom.toFixed(2)} ${boxWidth.toFixed(2)} ${boxHeight.toFixed(2)} re W n ${width.toFixed(2)} 0 0 ${height.toFixed(2)} ${(left + (boxWidth - width) * positionX).toFixed(2)} ${(bottom + (boxHeight - height) * (1 - positionY)).toFixed(2)} cm /${image.name} Do Q`);
        const border = Number(element.props.borderWidth ?? 0), borderColor = color(element.props.borderColor) ?? "0 0 0";
        if (Number.isFinite(border) && border > 0) content.push(`q ${borderColor} RG ${(border * MM).toFixed(2)} w ${left.toFixed(2)} ${bottom.toFixed(2)} ${boxWidth.toFixed(2)} ${boxHeight.toFixed(2)} re S Q`);
      }
    } else if (element.type === "barcode") {
      const code = reportBarcode(element, data);
      if (!code) {
        if (degrees) content.push("Q");
        continue;
      }
      const horizontal = element.box.width / code.width, vertical = element.box.height / code.height;
      const stepX = code.kind === "qrcode" ? Math.min(horizontal, vertical) : horizontal;
      const stepY = code.kind === "qrcode" ? stepX : vertical;
      const left = x + (element.box.width - code.width * stepX) / 2;
      const top = y - (element.box.height - code.height * stepY) / 2;
      content.push(`q 1 g ${boxPath(x, y - element.box.height, element.box.width, element.box.height)} f Q`);
      content.push("q 0 g");
      for (const rect of code.rects) {
        content.push(`${boxPath(left + rect.x * stepX, top - (rect.y + rect.height) * stepY, rect.width * stepX, rect.height * stepY)} f`);
      }
      content.push("Q");
    } else if (element.type === "chart") {
      drawChart(content, element, data, x, y);
    } else if (element.type === "crosstab") {
      drawCrosstab(content, element, document, data, x, y);
    } else if (element.type === "text") {
      const textColor = typeof element.props.color === "string" && /^#[0-9a-f]{6}$/i.test(element.props.color) ? [1, 3, 5].map((i) => (parseInt(String(element.props.color).slice(i, i + 2), 16) / 255).toFixed(3)).join(" ") : "0 0 0";
      content.push(`q ${textColor} rg`);
      const text = String(element.props.text ?? "");
      const flow = original === source && wrappedText(source, section);
      if (flow) {
        // The place of the baseline in a line of this height, as browsers set Helvetica and Arial.
        const baseline = (flow.lineHeight * MM / size - 1.117) / 2 + 0.905;
        // The lines were measured with this spacing. The next Q ends it.
        if (typeof element.props.letterSpacing === "number" && element.props.letterSpacing) content.push(`${element.props.letterSpacing.toFixed(2)} Tc`);
        for (const line of flow.lines) textLine(content, x + line.x, y - line.top - baseline * size / MM, line.text, size, bold);
      } else if (placed.textFragment !== undefined || element.props.wrap === false) {
        text.split("\n").forEach((line, index) => boxLine(content, element, x, y - index * (size / MM) * LINE_HEIGHT, line, size, bold));
      } else for (const line of brokenText(element, text).lines) boxLine(content, element, x, y - line.top, line.text, size, bold);
      content.push("Q");
    } else if (element.type === "field") {
      const textColor = typeof element.props.color === "string" && /^#[0-9a-f]{6}$/i.test(element.props.color) ? [1, 3, 5].map((i) => (parseInt(String(element.props.color).slice(i, i + 2), 16) / 255).toFixed(3)).join(" ") : "0 0 0";
      const label = typeof element.props.label === "string" ? element.props.label.toUpperCase() : "";
      if (label) {
        content.push(`q ${LABEL_COLOR} rg`);
        boxLine(content, element, x, y, label, LABEL_SIZE, bold);
        content.push("Q");
      }
      const valueTop = label ? y - LABEL_SIZE / MM * LINE_HEIGHT : y;
      content.push(`q ${textColor} rg`);
      const value = fieldText(document, element, data, placed.scopeRows, pageNumber, totalPages);
      if (element.props.wrap === false) boxLine(content, element, x, valueTop, value, size, bold);
      else for (const line of brokenText(element, value).lines) boxLine(content, element, x, valueTop - line.top, line.text, size, bold);
      content.push("Q");
    } else if (element.type === "line") {
      const { vertical, thickness, color, dash } = lineStroke(element);
      const { width, height } = element.box;
      // A stroke lies on both sides of its path, so the path runs through the middle of the box.
      const [fromX, fromY] = vertical ? [x + width / 2, y] : [x, y - height / 2];
      const [toX, toY] = vertical ? [fromX, y - height] : [x + width, fromY];
      if (thickness > 0) content.push(`q ${rgb(color)} RG ${points(thickness)} w ${dash ? `[${dash.map(points).join(" ")}] 0 d ` : ""}${points(fromX)} ${points(fromY)} m ${points(toX)} ${points(toY)} l S Q`);
    } else if (element.type === "rect") {
      const rgb = (value: unknown, fallback: string) => {
        const hex = typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
        return [1, 3, 5].map((index) => (parseInt(hex.slice(index, index + 2), 16) / 255).toFixed(3)).join(" ");
      };
      const rect = `${(x * MM).toFixed(2)} ${((y - element.box.height) * MM).toFixed(2)} ${(element.box.width * MM).toFixed(2)} ${(element.box.height * MM).toFixed(2)} re`;
      if (typeof element.props.background === "string" && /^#[0-9a-f]{6}$/i.test(element.props.background)) content.push(`q ${rgb(element.props.background, "#ffffff")} rg ${rect} f Q`);
      const width = Number(element.props.borderWidth ?? element.props.strokeWidth ?? 0.4);
      content.push(
        `q ${rgb(element.props.borderColor ?? element.props.color, "#cbd5e1")} RG ${(Math.max(0, Number.isFinite(width) ? width : 0.4) * MM).toFixed(2)} w ${rect} S Q`,
      );
    } else if (element.type === "pageNumber") {
      const color = typeof element.props.color === "string" && /^#[0-9a-f]{6}$/i.test(element.props.color) ? rgb(element.props.color) : "0 0 0";
      content.push(`q ${color} rg`);
      boxLine(content, element, x, y, pageNumberText(document, element, pageNumber, totalPages), size, bold);
      content.push("Q");
    } else if (element.type === "table") {
      const columns = Array.isArray(element.props.columns)
        ? (element.props.columns as Array<Record<string, unknown>>)
        : [];
      const rows = placed.rows ?? [];
      const rowHeight = Number(element.props.rowHeight ?? 7);
      const headerHeight = Number(element.props.headerHeight ?? 6);
      const widths = tableColumnWidths(columns, element.box.width);
      const rgb = (value: unknown, fallback: string) => {
        const hex = typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
        return [1, 3, 5].map((index) => (parseInt(hex.slice(index, index + 2), 16) / 255).toFixed(3)).join(" ");
      };
      const headerColor = rgb(element.props.tableHeaderColor, "#f1f4f8");
      const bodyColor = typeof element.props.background === "string" && /^#[0-9a-f]{6}$/i.test(element.props.background) ? rgb(element.props.background, "#ffffff") : null;
      const borderColor = rgb(element.props.tableBorderColor, "#bfc9d6");
      const headerTextColor = rgb(tableHeaderTextColor(element.props.tableHeaderColor), "#000000");
      const requestedBorder = Number(element.props.tableBorderWidth ?? 0.2);
      const borderWidth = Number.isFinite(requestedBorder) ? Math.max(0, Math.min(3, requestedBorder)) : 0.2;
      const drawCell = (left: number, top: number, width: number, height: number, text: string, header: boolean, align: unknown, rowStyle?: { color?: string; background?: string; bold?: boolean }) => {
        const bottom = top - height;
        if (header) content.push(`q ${headerColor} rg ${(left * MM).toFixed(2)} ${(bottom * MM).toFixed(2)} ${(width * MM).toFixed(2)} ${(height * MM).toFixed(2)} re f Q`);
        else if (rowStyle?.background || bodyColor) content.push(`q ${rowStyle?.background ? rgb(rowStyle.background, "#ffffff") : bodyColor} rg ${(left * MM).toFixed(2)} ${(bottom * MM).toFixed(2)} ${(width * MM).toFixed(2)} ${(height * MM).toFixed(2)} re f Q`);
        if (borderWidth > 0) content.push(`q ${borderColor} RG ${(borderWidth * MM).toFixed(2)} w ${(left * MM).toFixed(2)} ${(bottom * MM).toFixed(2)} ${(width * MM).toFixed(2)} ${(height * MM).toFixed(2)} re S Q`);
        const size = 7;
        const strong = header || rowStyle?.bold === true;
        const textWidth = textWidthMm(text, size, strong);
        if (textWidth > Math.max(0, width - 2)) content.clippedCells++;
        const textX = align === "right" ? Math.max(left + 1, left + width - textWidth - 1) : align === "center" ? Math.max(left + 1, left + (width - textWidth) / 2) : left + 1;
        content.push(`q ${(left * MM).toFixed(2)} ${(bottom * MM).toFixed(2)} ${(width * MM).toFixed(2)} ${(height * MM).toFixed(2)} re W n`);
        if (header) content.push(`${headerTextColor} rg`);
        else if (rowStyle?.color) content.push(`${rgb(rowStyle.color, "#000000")} rg`);
        textLine(content, textX, top - Math.min(height - 0.5, 3.5), text, size, strong);
        content.push("Q");
      };
      const drawRow = (top: number, height: number, values: string[], header: boolean, rowStyle?: { color?: string; background?: string; bold?: boolean }) => {
        let left = x;
        widths.forEach((width, index) => { drawCell(left, top, width, height, values[index] ?? "", header, columns[index]?.align, rowStyle); left += width; });
      };
      const groups = tableHeaderGroups(columns);
      const grouped = groups.some((group) => group.label);
      const matrix = tableHeaderMatrix(element.props.headerRows, columns.length);
      const matrixRows = matrix ? (element.props.headerRows as unknown[]).length : 0;
      if (placed.showTableHeader !== false) {
        if (matrix) {
          for (const cell of matrix) {
            const left = x + widths.slice(0, cell.column).reduce((sum, part) => sum + part, 0);
            const width = widths.slice(cell.column, cell.column + cell.colSpan).reduce((sum, part) => sum + part, 0);
            drawCell(left, y - cell.row * headerHeight, width, cell.rowSpan * headerHeight, cell.label, true, cell.align);
          }
        } else if (!grouped) drawRow(y, headerHeight, columns.map((column) => String(column.label ?? column.key ?? "")), true);
        else {
          let left = x;
          for (const group of groups) {
            const width = widths.slice(group.start, group.start + group.count).reduce((sum, part) => sum + part, 0);
            if (group.label) {
              drawCell(left, y, width, headerHeight, group.label, true, "center");
              let childLeft = left;
              for (let index = group.start; index < group.start + group.count; index++) {
                drawCell(childLeft, y - headerHeight, widths[index]!, headerHeight, String(columns[index]!.label ?? columns[index]!.key ?? ""), true, columns[index]!.align);
                childLeft += widths[index]!;
              }
            } else drawCell(left, y, width, headerHeight * 2, String(columns[group.start]!.label ?? columns[group.start]!.key ?? ""), true, columns[group.start]!.align);
            left += width;
          }
        }
      }
      let rowY = y - (placed.showTableHeader === false ? 0 : headerHeight * (matrixRows || (grouped ? 2 : 1)));
      const mergeOrigins = new Map<string, { colSpan: number; rowSpan: number; style: Record<string, unknown> }>();
      const covered = new Set<string>();
      for (const candidate of Array.isArray(element.props.merges) ? element.props.merges : []) {
        if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) continue;
        const spec = candidate as Record<string, unknown>;
        const row = Number(spec.row) - (placed.rowOffset ?? 0), col = Number(spec.col);
        const colSpan = Number(spec.colSpan ?? 1), rowSpan = Number(spec.rowSpan ?? 1);
        if (![row, col, colSpan, rowSpan].every(Number.isInteger) || row < 0 || col < 0 || rowSpan < 1 || colSpan < 1 || row + rowSpan > rows.length || col + colSpan > columns.length) continue;
        const style = spec.style && typeof spec.style === "object" && !Array.isArray(spec.style) ? spec.style as Record<string, unknown> : {};
        mergeOrigins.set(`${row}:${col}`, { colSpan, rowSpan, style });
        for (let r = row; r < row + rowSpan; r++) for (let c = col; c < col + colSpan; c++) if (r !== row || c !== col) covered.add(`${r}:${c}`);
      }
      for (const [rowIndex, row] of rows.entries()) {
        const rowRules = Array.isArray(element.props.rowRules) ? element.props.rowRules : element.props.rowCondition ? [element.props.rowCondition] : [];
        const rowStyle = reportCondition({ conditions: rowRules }, data, row && typeof row === "object" && !Array.isArray(row) ? row as Record<string, unknown> : undefined);
        let left = x;
        columns.forEach((column, colIndex) => {
          const width = widths[colIndex]!;
          if (!covered.has(`${rowIndex}:${colIndex}`)) {
            const merge = mergeOrigins.get(`${rowIndex}:${colIndex}`);
            const raw = row && typeof row === "object" ? (row as Record<string, unknown>)[String(column.key ?? "")] : "";
            const mergeStyle = merge?.style;
            drawCell(left, rowY, widths.slice(colIndex, colIndex + (merge?.colSpan ?? 1)).reduce((sum, part) => sum + part, 0), rowHeight * (merge?.rowSpan ?? 1), tableCellText(raw, column, document.locale), false, column.align, { ...rowStyle, ...(typeof mergeStyle?.color === "string" ? { color: mergeStyle.color } : {}), ...(typeof mergeStyle?.background === "string" ? { background: mergeStyle.background } : {}), ...(typeof mergeStyle?.bold === "boolean" ? { bold: mergeStyle.bold } : {}) });
          }
          left += width;
        });
        rowY -= rowHeight;
      }
    }
    if (degrees) content.push("Q");
  }
}

/** Dependency-free PDF 1.4 writer that follows the same pagination as the HTML print renderer. */
export function exportPdf(document: ReportDocumentV1, data: Record<string, unknown> = {}, diagnostics?: PdfDiagnostics): Uint8Array {
  data = withParameterDefaults(document, data);
  const layouts = paginateReport(document, { data });
  const images = new Map<string, { name: string; data: PdfImageData }>();
  let unsupportedImages = 0;
  for (const element of document.bands.flatMap((band) => band.elements)) {
    if (element.type !== "image" || typeof element.props.src !== "string" || !element.props.src) continue;
    if (images.has(element.props.src)) continue;
    const decoded = decodePdfImage(element.props.src);
    if (decoded) images.set(element.props.src, { name: `Im${images.size + 1}`, data: decoded });
    else unsupportedImages++;
  }
  const totalPages = layouts.length;
  const bodyTop = document.page.height - document.page.margins.top;
  const pages: PdfContent[] = layouts.map((layout, index) => {
    const content = Object.assign([] as string[], { unsupportedCharacters: 0, clippedCells: 0, limitedGraphics: 0 });
    for (const placed of layout.bands) {
      drawBand(document, placed, data, index + 1, totalPages, bodyTop, content, images);
    }
    return content;
  });
  if (diagnostics) {
    diagnostics.unsupportedCharacters = pages.reduce((sum, page) => sum + page.unsupportedCharacters, 0);
    diagnostics.unsupportedImages = unsupportedImages;
    diagnostics.clippedCells = pages.reduce((sum, page) => sum + page.clippedCells, 0);
    diagnostics.limitedGraphics = pages.reduce((sum, page) => sum + page.limitedGraphics, 0);
  }

  const width = (document.page.width * MM).toFixed(2);
  const height = (document.page.height * MM).toFixed(2);
  const objects: string[] = [];
  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  objects.push("<< /Type /Pages /Kids [] /Count 0 >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const firstPageObject = 5;
  const firstContentObject = firstPageObject + totalPages;
  let nextImageObject = firstContentObject + totalPages;
  const imageObjects: string[] = [];
  const imageResources: string[] = [];
  for (const image of images.values()) {
    const ref = nextImageObject++;
    const maskRef = image.data.alpha ? nextImageObject++ : null;
    imageResources.push(`/${image.name} ${ref} 0 R`);
    const { width: w, height: h, colors, bytes, filter, alpha } = image.data;
    imageObjects.push(`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /Device${colors === 1 ? "Gray" : "RGB"} /BitsPerComponent 8 /Filter /${filter} /Length ${bytes.length}${maskRef ? ` /SMask ${maskRef} 0 R` : ""} >>\nstream\n${bytes.toString("latin1")}\nendstream`);
    if (alpha) imageObjects.push(`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${alpha.length} >>\nstream\n${alpha.toString("latin1")}\nendstream`);
  }
  objects[1] = `<< /Type /Pages /Kids [${pages
    .map((_, index) => `${firstPageObject + index} 0 R`)
    .join(" ")}] /Count ${totalPages} >>`;
  pages.forEach((_, index) => {
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << ${imageResources.join(" ")} >> >> /Contents ${firstContentObject + index} 0 R >>`,
    );
  });
  pages.forEach((page) => {
    const stream = page.join("\n");
    objects.push(`<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`);
  });
  objects.push(...imageObjects);

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(pdf, "latin1"));
}
