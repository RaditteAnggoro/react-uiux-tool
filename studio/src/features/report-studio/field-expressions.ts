import { DATE_STYLES, type DateStyle } from "../../../../src/reports/core/table";
import { evaluateExpression } from "../../../../src/reports/core/expressions";
import type { ReportElement } from "../../../../src/reports/core/types";

/** The two expressions with their own controls: the print date and an amount in words. Any other expression is typed. */
export const printDate = (style: DateStyle) => `FORMAT_DATE(TODAY(), "${style}")`;
export const amountInWords = (value: string, unit: string) => `TERBILANG(${value.trim()}${unit.trim() ? `, "${unit.trim().replaceAll('"', "")}"` : ""})`;

export function printDateStyle(expression: unknown): DateStyle | null {
  const match = typeof expression === "string" && /^\s*FORMAT_DATE\(\s*TODAY\(\)\s*(?:,\s*"(\w+)"\s*)?\)\s*$/i.exec(expression);
  return match ? DATE_STYLES.find((style) => style === match[1]) ?? "short" : null;
}

export function wordsOf(expression: unknown): { value: string; unit: string } | null {
  const match = typeof expression === "string" && /^\s*TERBILANG\((.*?)(?:,\s*"([^"]*)"\s*)?\)\s*$/is.exec(expression);
  if (!match) return null;
  // `TERBILANG(a) = TERBILANG(b)` also starts and ends like one call.
  let depth = 0;
  for (const character of match[1]!) if (character === "(") depth++; else if (character === ")" && --depth < 0) return null;
  return { value: match[1]!.trim(), unit: match[2] ?? "" };
}

/** What the canvas shows in a field. A date and an amount in words show their result as it prints, since the formula says little about their size. */
export function fieldSample(element: ReportElement, locale: string, data: Record<string, unknown> | undefined): { text: string; printed: boolean } {
  const { expression } = element.props;
  if (printDateStyle(expression) || wordsOf(expression)) {
    const result = evaluateExpression(String(expression), { datasets: data, locale });
    if (result.ok && typeof result.value === "string") return { text: result.value, printed: true };
  }
  return { text: String(element.bindings?.path || expression || ""), printed: false };
}
