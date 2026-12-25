import { drawOrder, wrappedText } from "../core/text-wrap.js";
import { reportCondition } from "../core/conditions.js";
import { withParameterDefaults } from "../core/parameters.js";
import { imagePosition } from "../core/image-position.js";
import { formatReportDate, tableCellText, tableColumnWidths, tableHeaderGroups, tableHeaderTextColor } from "../core/table.js";
import type { ReportBand, ReportDocumentV1, ReportElement } from "../core/types.js";
import { evaluateExpression } from "../core/expressions.js";
import { toDecimalString } from "../core/decimal.js";
import { firstValue } from "../core/data.js";
import { imagePath, reportImage } from "../core/image-source.js";
import { paginateReport, type PlacedBand } from "../core/pagination.js";
import { pageNumberText } from "../core/print-layout.js";
import { renderChartSvg, reportChartOptions } from "./chart.js";
import { summarizeCrosstab } from "../core/crosstab.js";
import { reportBarcode } from "../core/barcode.js";
import { lineBackground, lineStroke } from "../core/line.js";
import { watermarkLayout } from "../core/watermark.js";

export interface RenderOptions {
  /** Synthetic rows keyed by dataset id, used instead of live data. */
  data?: Record<string, unknown>;
  page?: number;
  totalPages?: number;
}

const SAFE_IMAGE = /^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/;

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fieldValue(
  document: ReportDocumentV1,
  props: Record<string, unknown>,
  binding: string,
  options: RenderOptions,
  page: number,
  totalPages: number,
): string {
  if (typeof props.expression === "string" && props.expression.trim()) {
    const result = evaluateExpression(props.expression, {
      datasets: options.data,
      locale: document.locale,
      page,
      totalPages,
    });
    if (!result.ok) return escapeHtml(`#${result.error}`);
    const value = result.value;
    if (value === null) return escapeHtml(props.emptyText ?? "—");
    if (typeof value === "boolean" || typeof value === "string") return escapeHtml(value);
    return escapeHtml(toDecimalString(value));
  }
  const raw = firstValue(options.data, binding);
  if (raw === undefined || raw === null || raw === "") return escapeHtml(props.emptyText ?? "—");
  const format = String(props.format ?? "");
  if (format === "currency" || format === "decimal") {
    return escapeHtml(tableCellText(raw, { format, decimals: props.decimals }, document.locale));
  }
  if (format === "date") return escapeHtml(formatReportDate(raw, document.locale));
  return escapeHtml(raw);
}

function styleFor(document: ReportDocumentV1, props: Record<string, unknown>): string {
  const tokens = document.styleTokens as {
    colors?: Record<string, string>;
    fonts?: Record<string, string>;
  };
  const declarations: string[] = [];
  const fontSize = Number(props.fontSize ?? 9);
  declarations.push(`font-size:${Number.isFinite(fontSize) ? fontSize : 9}pt`);
  const rawFont = typeof props.font === "string" ? props.font : tokens.fonts?.body;
  const font = sanitizeFont(rawFont);
  if (font) declarations.push(`font-family:${font}`);
  if (props.fontWeight) declarations.push(`font-weight:${Number(props.fontWeight) || 400}`);
  const color =
    typeof props.color === "string" && /^#[0-9A-Fa-f]{3,8}$/.test(props.color)
      ? props.color
      : tokens.colors?.text;
  if (color) declarations.push(`color:${color}`);
  if (props.align === "right" || props.align === "center" || props.align === "left" || props.align === "justify") {
    declarations.push(`text-align:${props.align}`);
  }
  if (props.italic === true) declarations.push("font-style:italic");
  const decorations: string[] = [];
  if (props.underline === true) decorations.push("underline");
  if (props.strike === true) decorations.push("line-through");
  if (decorations.length) declarations.push(`text-decoration:${decorations.join(" ")}`);
  if (typeof props.letterSpacing === "number") {
    declarations.push(`letter-spacing:${props.letterSpacing}pt`);
  }
  if (typeof props.lineHeight === "number") declarations.push(`line-height:${props.lineHeight}`);
  if (typeof props.background === "string" && /^#[0-9A-Fa-f]{3,8}$/.test(props.background)) {
    declarations.push(`background:${props.background}`);
  }
  return declarations.join(";");
}

/** Fonts may only contain a conservative family-name alphabet. */
export function sanitizeFont(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/[^A-Za-z0-9 \-,._]/g, "").trim().slice(0, 160);
}

function boxStyle(element: ReportElement, extra = ""): string {
  const { x, y, width, height } = element.box;
  const extras: string[] = ["box-sizing:border-box"];
  const borderWidth = Number(element.props.borderWidth ?? 0);
  if (borderWidth > 0) {
    const color =
      typeof element.props.borderColor === "string" && /^#[0-9A-Fa-f]{3,8}$/.test(element.props.borderColor)
        ? element.props.borderColor
        : "#CBD5E1";
    extras.push(`border:${borderWidth}mm solid ${color}`);
  }
  if (typeof element.props.rotation === "number" && element.props.rotation !== 0) {
    extras.push(`transform:rotate(${element.props.rotation}deg)`);
  }
  if (element.props.wrap === false) extras.push("white-space:nowrap");
  return `position:absolute;left:${x}mm;top:${y}mm;width:${width}mm;height:${height}mm;overflow:hidden;${extras.join(";")}${extra ? `;${extra}` : ""}`;
}


function renderCrosstab(
  document: ReportDocumentV1,
  element: ReportElement,
  data: Record<string, unknown> | undefined,
  style: string,
): string {
  const matrix = summarizeCrosstab(element, data, document.locale);
  const renderRow = (row: string[], heading = false) => `<tr>${row.map((value, index) => {
    const tag = heading || index === 0 ? "th" : "td";
    return `<${tag} style="text-align:${index === 0 ? "left" : "right"}">${escapeHtml(value)}</${tag}>`;
  }).join("")}</tr>`;
  const limit = matrix.limited ? '<p>Only the first 100 rows and columns are shown. Totals cover displayed data.</p>' : "";
  return `<div class="el el-crosstab" data-id="${escapeHtml(element.id)}" style="${boxStyle(element, style)}">${limit}<table><thead>${renderRow(matrix.header, true)}</thead><tbody>${matrix.rows.map(row => renderRow(row)).join("")}</tbody><tfoot>${renderRow(matrix.footer, true)}</tfoot></table></div>`;
}

const mm = (value: number) => `${Number(value.toFixed(3))}mm`;

function renderElement(
  document: ReportDocumentV1,
  element: ReportElement,
  section: readonly ReportElement[],
  options: RenderOptions,
  rowScope: Record<string, unknown> | undefined,
  page: number,
  totalPages: number,
): string {
  const condition = reportCondition(element, options.data);
  if (condition.hidden) return "";
  const props = element.props;
  const binding = typeof element.bindings?.path === "string" ? element.bindings.path : "";
  const conditionCss = `${condition.color ? `;color:${condition.color}` : ""}${condition.background ? `;background:${condition.background}` : ""}`;
  const style = `${styleFor(document, props)}${conditionCss}`;
  const scopedOptions: RenderOptions = rowScope
    ? { ...options, data: { ...(options.data ?? {}), row: rowScope } }
    : options;

  switch (element.type) {
    case "text": {
      const rawText = String(props.text ?? "");
      const list = props.list === "bullet" || props.list === "number" ? props.list : null;
      const content = list
        ? rawText
            .split("\n")
            .map((line, index) => `${list === "bullet" ? "•" : `${index + 1}.`} ${line}`)
            .join("\n")
        : rawText;
      const flow = wrappedText(element, section);
      if (flow) {
        const border = Math.max(0, Number(props.borderWidth ?? 0) || 0);
        const align = props.align === "right" || props.align === "center" ? props.align : "left";
        const font = style.includes("font-family:") ? "" : ";font-family:Helvetica,Arial,sans-serif";
        const lines = flow.lines.map((line) => `<span class="el-line" style="left:${mm(line.left - border)};top:${mm(line.top - border)};width:${mm(line.width)};line-height:${mm(flow.lineHeight)};text-align:${align}">${escapeHtml(line.text)}</span>`).join("");
        return `<div class="el el-text" data-id="${escapeHtml(element.id)}" style="${boxStyle(element, style)}${font};overflow:visible">${lines}</div>`;
      }
      return `<div class="el el-text" data-id="${escapeHtml(element.id)}" style="${boxStyle(element, style)};white-space:${props.wrap === false ? "pre" : "pre-wrap"}">${escapeHtml(content)}</div>`;
    }
    case "field": {
      const label = typeof props.label === "string" && props.label
        ? `<span class="el-label">${escapeHtml(props.label)}</span>`
        : "";
      const value = fieldValue(document, props, binding, scopedOptions, page, totalPages);
      return `<div class="el el-field" data-id="${escapeHtml(element.id)}" style="${boxStyle(element, style)}">${label}<span class="el-value">${value}</span></div>`;
    }
    case "image": {
      const src = reportImage(element, scopedOptions.data);
      const alt = escapeHtml(props.alt ?? "");
      const fit = props.fit === "cover" ? "cover" : "contain";
      if (src && SAFE_IMAGE.test(src)) {
        return `<div class="el el-image" data-id="${escapeHtml(element.id)}" style="${boxStyle(element, style)}"><img alt="${alt}" src="${src}" style="width:100%;height:100%;object-fit:${fit};object-position:${imagePosition(props.positionX)}% ${imagePosition(props.positionY)}%" /></div>`;
      }
      // The frame marks a picture that is still to be chosen. A record without a picture prints nothing.
      return `<div class="el el-image${imagePath(element) ? "" : " el-image-empty"}" data-id="${escapeHtml(element.id)}" style="${boxStyle(element)}" role="img" aria-label="${alt}"></div>`;
    }
    case "barcode": {
      const code = reportBarcode(element, scopedOptions.data);
      if (!code) return `<div class="el" data-id="${escapeHtml(element.id)}" style="${boxStyle(element, style)}">Barcode value unavailable</div>`;
      const rectangles = code.rects.map(({ x, y, width, height }) => `<rect x="${x}" y="${y}" width="${width}" height="${height}"/>`).join("");
      return `<div class="el el-barcode" data-id="${escapeHtml(element.id)}" style="${boxStyle(element)};background:white"><svg style="width:100%;height:100%" role="img" aria-label="${code.kind === "qrcode" ? "QR Code" : "Code 128"}" viewBox="0 0 ${code.width} ${code.height}" preserveAspectRatio="${code.kind === "qrcode" ? "xMidYMid meet" : "none"}" shape-rendering="crispEdges" fill="black">${rectangles}</svg></div>`;
    }
    case "table":
      return "";
    case "chart": {
      const svg = renderChartSvg(reportChartOptions(element, scopedOptions.data, document.locale));
      return `<div class="el el-chart" data-id="${escapeHtml(element.id)}" style="${boxStyle(element, style)}">${svg}</div>`;
    }
    case "crosstab": {
      return renderCrosstab(document, element, options.data, style);
    }
    case "line":
      // A line has no border of its own, even when a style for boxes was applied to it.
      return `<div class="el el-line" data-id="${escapeHtml(element.id)}" style="${boxStyle({ ...element, props: { rotation: props.rotation } }, `background:${lineBackground(lineStroke(element), mm)}`)}"></div>`;
    case "rect": {
      const colorValue = props.borderColor ?? props.color;
      const color = typeof colorValue === "string" && /^#[0-9A-Fa-f]{3,8}$/.test(colorValue) ? colorValue : "#CBD5E1";
      const fill = `border:${Number(props.borderWidth ?? props.strokeWidth) || 0.4}mm solid ${color};background:${typeof props.background === "string" && /^#[0-9A-Fa-f]{3,8}$/.test(props.background) ? props.background : "transparent"}`;
      return `<div class="el el-${element.type}" data-id="${escapeHtml(element.id)}" style="${boxStyle(element, fill)}"></div>`;
    }
    case "pageNumber": {
      const text = pageNumberText(document, element, page, totalPages);
      return `<div class="el el-page-number" data-id="${escapeHtml(element.id)}" style="${boxStyle(element, style)}">${escapeHtml(text)}</div>`;
    }
    case "spacer":
    default:
      return `<div class="el el-spacer" data-id="${escapeHtml(element.id)}" style="${boxStyle(element)}"></div>`;
  }
}

function renderTable(
  document: ReportDocumentV1,
  element: ReportElement,
  columns: Array<Record<string, unknown>>,
  rows: unknown[],
  style: string,
  _page: number,
  _totalPages: number,
  showHeader = true,
  data?: Record<string, unknown>,
  rowOffset = 0,
): string {
  const props = element.props;
  const safeColor = (value: unknown, fallback: string) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  const headerColor = safeColor(props.tableHeaderColor, "#f1f4f8");
  const borderColor = safeColor(props.tableBorderColor, "#bfc9d6");
  const borderWidth = Math.max(0, Math.min(3, Number.isFinite(Number(props.tableBorderWidth)) ? Number(props.tableBorderWidth) : 0.2));
  const rowHeight = Number.isFinite(Number(props.rowHeight)) && Number(props.rowHeight) > 1 ? Number(props.rowHeight) : 7;
  const headerHeight = Number.isFinite(Number(props.headerHeight)) && Number(props.headerHeight) >= 0 ? Number(props.headerHeight) : 6;
  const groups = tableHeaderGroups(columns);
  const grouped = groups.some((group) => group.label);
  const headerRows = Array.isArray(props.headerRows)
    ? (props.headerRows as Array<Array<Record<string, unknown>>>)
    : null;
  const headerCell = (column: Record<string, unknown>, rowSpan = false) => {
      const align = column.align === "right" ? "right" : column.align === "center" ? "center" : "left";
      return `<th${rowSpan ? ' rowspan="2"' : ""} style="text-align:${align};background:${headerColor};color:${tableHeaderTextColor(headerColor)};border:${borderWidth}mm solid ${borderColor}">${escapeHtml(column.label ?? column.key ?? "")}</th>`;
    };
  const header = headerRows
    ? headerRows
        .map(
          (row) =>
            `<tr style="height:${headerHeight}mm">${row
              .map((cell) => {
                const span = Math.max(1, Number(cell.colSpan) || 1);
                const rowSpan = Math.max(1, Number(cell.rowSpan) || 1);
                const align = cell.align === "right" ? "right" : cell.align === "center" ? "center" : "left";
                return `<th colspan="${span}" rowspan="${rowSpan}" style="text-align:${align};background:${headerColor};color:${tableHeaderTextColor(headerColor)};border:${borderWidth}mm solid ${borderColor}">${escapeHtml(cell.label ?? "")}</th>`;
              })
              .join("")}</tr>`,
        )
        .join("")
    : grouped ? `<tr style="height:${headerHeight}mm">${groups.map((group) => group.label
    ? `<th colspan="${group.count}" style="text-align:center;background:${headerColor};color:${tableHeaderTextColor(headerColor)};border:${borderWidth}mm solid ${borderColor}">${escapeHtml(group.label)}</th>`
    : headerCell(columns[group.start]!, true)).join("")}</tr><tr style="height:${headerHeight}mm">${groups.filter((group) => group.label).flatMap((group) => columns.slice(group.start, group.start + group.count).map((column) => headerCell(column))).join("")}</tr>`
    : `<tr style="height:${headerHeight}mm">${columns.map((column) => headerCell(column)).join("")}</tr>`;
  const mergeSpecs = Array.isArray(props.merges)
    ? (props.merges as Array<Record<string, unknown>>)
    : [];
  const mergeOrigins = new Map<string, { colSpan: number; rowSpan: number; style: Record<string, unknown> }>();
  const mergeCovered = new Set<string>();
  for (const spec of mergeSpecs) {
    const row = Number(spec.row) - rowOffset;
    const col = Number(spec.col);
    if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || col < 0 || row >= rows.length || col >= columns.length) continue;
    const colSpan = Math.max(1, Math.min(columns.length - col, Number(spec.colSpan) || 1));
    const rowSpan = Math.max(1, Number(spec.rowSpan) || 1);
    if (row + rowSpan > rows.length) continue;
    mergeOrigins.set(`${row}:${col}`, {
      colSpan,
      rowSpan,
      style: spec.style && typeof spec.style === "object" ? (spec.style as Record<string, unknown>) : {},
    });
    for (let r = row; r < row + rowSpan; r += 1) {
      for (let c = col; c < col + colSpan; c += 1) {
        if (r !== row || c !== col) mergeCovered.add(`${r}:${c}`);
      }
    }
  }
  const rowRules = Array.isArray(props.rowRules)
    ? (props.rowRules as Array<Record<string, unknown>>)
    : props.rowCondition
      ? [props.rowCondition as Record<string, unknown>]
      : [];
  const body = rows.length
    ? rows
        .map((row, rowIndex) => {
          const rowRecord = row && typeof row === "object" && !Array.isArray(row) ? (row as Record<string, unknown>) : undefined;
          const rowStyle = reportCondition({ conditions: rowRules }, data, rowRecord);
          const cells = columns
            .map((column, colIndex) => {
              if (mergeCovered.has(`${rowIndex}:${colIndex}`)) return "";
              const origin = mergeOrigins.get(`${rowIndex}:${colIndex}`);
              const key = String(column.key ?? "");
              const align = column.align === "right" ? "right" : column.align === "center" ? "center" : "left";
              const raw = row && typeof row === "object" ? (row as Record<string, unknown>)[key] : undefined;
              const cell = escapeHtml(raw === undefined || raw === null || raw === "" ? (props.emptyText ?? "—") : tableCellText(raw, column, document.locale));
              const extraStyle = origin?.style ?? {};
              const spans = origin
                ? `${origin.colSpan > 1 ? ` colspan="${origin.colSpan}"` : ""}${origin.rowSpan > 1 ? ` rowspan="${origin.rowSpan}"` : ""}`
                : "";
              return `<td${spans} style="text-align:${align};border:${borderWidth}mm solid ${borderColor}${rowStyle.color ? `;color:${rowStyle.color}` : ""}${rowStyle.background ? `;background:${rowStyle.background}` : ""}${rowStyle.bold ? ";font-weight:700" : ""}${rowStyle.italic ? ";font-style:italic" : ""}${typeof extraStyle.color === "string" ? `;color:${safeColor(extraStyle.color, "#111827")}` : ""}${typeof extraStyle.background === "string" ? `;background:${safeColor(extraStyle.background, "#ffffff")}` : ""}">${cell}</td>`;
            })
            .join("");
          return `<tr style="height:${rowHeight}mm">${cells}</tr>`;
        })
        .join("")
    : `<tr><td class="el-empty" colspan="${Math.max(columns.length, 1)}">${escapeHtml(props.emptyText ?? "")}</td></tr>`;
  const colgroup = tableColumnWidths(columns, 100).map((width) => `<col style="width:${width}%">`).join("");
  return `<div class="el el-table" data-id="${escapeHtml(element.id)}" style="${boxStyle(element, style)}"><table><colgroup>${colgroup}</colgroup>${showHeader ? `<thead>${header}</thead>` : ""}<tbody>${body}</tbody></table></div>`;
}

function renderBand(
  document: ReportDocumentV1,
  placed: PlacedBand,
  options: RenderOptions,
  page: number,
  totalPages: number,
): string {
  const { band } = placed;
  const bandOptions: RenderOptions = placed.scopeRows
    ? { ...options, data: { ...(options.data ?? {}), group: placed.scopeRows } }
    : options;
  const section = band.elements.filter((element) => !reportCondition(element, bandOptions.data).hidden);
  const elements = drawOrder(band.elements)
    .map((element) => {
      if (element.type === "table") {
        const condition = reportCondition(element, bandOptions.data);
        if (condition.hidden) return "";
        const columns = Array.isArray(element.props.columns)
          ? (element.props.columns as Array<Record<string, unknown>>)
          : [];
        const rows = placed.rows ?? [];
        const table = { ...element, props: { ...element.props, ...(condition.color ? { color: condition.color } : {}), ...(condition.background ? { background: condition.background } : {}) }, box: placed.rows ? { ...element.box, height: Math.max(0, placed.height - element.box.y) } : element.box };
        return renderTable(document, table, columns, rows, styleFor(document, table.props), page, totalPages, placed.showTableHeader !== false, bandOptions.data, placed.rowOffset ?? 0);
      }
      const rendered = placed.textFragment !== undefined && element.type === "text" ? { ...element, props: { ...element.props, text: placed.textFragment, lineHeight: 1.2 }, box: { ...element.box, height: Math.max(0, placed.height - element.box.y) } } : element;
      return renderElement(document, rendered, section, bandOptions, undefined, page, totalPages);
    })
    .join("");
  return `<section class="band band-${escapeHtml(band.kind)}" data-band="${escapeHtml(band.id)}" style="position:absolute;left:${document.page.margins.left}mm;right:${document.page.margins.right}mm;top:${document.page.margins.top + placed.y}mm;height:${placed.height}mm">${elements}</section>`;
}

/** Multi-page, deterministic print HTML. One authoritative layout for preview/print. */
export function renderReportHtml(
  document: ReportDocumentV1,
  options: RenderOptions = {},
): string {
  options = { ...options, data: withParameterDefaults(document, options.data) };
  const pages = paginateReport(document, { data: options.data });
  const totalPages = pages.length;
  const tokens = document.styleTokens as { colors?: Record<string, string> };
  const background = tokens.colors?.page ?? "#FFFFFF";
  const { page } = document;

  const mark = watermarkLayout(document);
  const watermark = mark ? `\n<div class="watermark" style="left:${mm(page.width / 2)};top:${mm(page.height / 2)};transform:translate(-50%,-50%) rotate(${mark.degrees}deg);color:${mark.color};font-size:${mark.size}pt">${escapeHtml(mark.text)}</div>` : "";

  const pageHtml = pages
    .map((layout, index) => {
      const number = index + 1;
      const bands = layout.bands
        .map((placed) => renderBand(document, placed, options, number, totalPages))
        .join("\n");
      return `<page class="report-page" data-page="${number}" data-report="${escapeHtml(document.id)}">
${bands}${watermark}
</page>`;
    })
    .join("\n");

  return `<!doctype html>
<html lang="${escapeHtml(document.locale)}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(document.title)}</title>
<style>
@page { size: ${page.width}mm ${page.height}mm; margin: 0; }
html, body { margin: 0; padding: 0; background: #EDEFF2; }
.report-page { display: block; position: relative; box-sizing: border-box; width: ${page.width}mm; min-height: ${page.height}mm; background: ${background}; padding: ${page.margins.top}mm ${page.margins.right}mm ${page.margins.bottom}mm ${page.margins.left}mm; margin: 0 auto; page-break-after: always; }
.report-page:last-child { page-break-after: auto; }
/* Lines and fills are backgrounds, which browsers leave out of a print unless they are asked for. */
.band { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
/* Over the page, so that a table fill or a scanned page does not hide it. Multiplied, so that it never covers a letter. */
.watermark { position: absolute; font-family: Helvetica, Arial, sans-serif; font-weight: 700; line-height: 1; white-space: pre; mix-blend-mode: multiply; pointer-events: none; user-select: none; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.el-line { position: absolute; white-space: pre; text-decoration: inherit; }
.el-table table { width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 8pt; }
.el-table th, .el-table td { padding: 1.2mm 1.5mm; border-bottom: 0.2mm solid #D6DCE5; }
.el-table th { background: #F1F4F8; font-weight: 600; }
.el-empty { color: #6B7280; text-align: center; }
.el-field { display: flex; flex-direction: column; justify-content: flex-start; }
.el-field .el-label { font-size: 6.5pt; text-transform: uppercase; letter-spacing: 0.02em; color: #6B7280; }
.el-image-empty { border: 0.3mm dashed #C3CBD6; }
@media print { html, body { background: #FFFFFF; } .report-page { margin: 0; } }
</style>
</head>
<body>
${pageHtml}
</body>
</html>
`;
}
