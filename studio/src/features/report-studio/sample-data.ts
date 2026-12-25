type Row = Record<string, unknown>;

/** Whether the sample data can hold a value for this path. The rows of a group come from their dataset. */
export const canHoldSample = (path: string): boolean => /^[\w$-]+(?:\.[\w$-]+)+$/.test(path) && !path.startsWith("group.");

const isRecord = (value: unknown): value is Row => typeof value === "object" && value !== null && !Array.isArray(value);

/** Every list of rows in the sample data, also one level deep, as a chart or table names it. */
export const rowPaths = (data: Row | undefined): string[] => {
  const lists = (record: Row, prefix: string) => Object.entries(record).flatMap(([key, value]) => Array.isArray(value) && isRecord(value[0]) ? [prefix + key] : []);
  return data ? [...lists(data, ""), ...Object.entries(data).flatMap(([key, value]) => isRecord(value) ? lists(value, `${key}.`) : [])] : [];
};

/** The columns a chart most likely shows: the first with words or dates, and the first with amounts. */
export function chartColumns(rows: Row[]): { categoryKey?: string; valueKey?: string } {
  const columns = Object.keys(rows[0] ?? {});
  const valueKey = columns.find((key) => rows.every((row) => isAmount(row[key])));
  const categoryKey = columns.find((key) => key !== valueKey && typeof rows[0]![key] === "string") ?? columns.find((key) => key !== valueKey);
  return { ...(categoryKey ? { categoryKey } : {}), ...(valueKey ? { valueKey } : {}) };
}

/** Whether a sample value can be written in words. */
export const isAmount = (value: unknown): boolean => typeof value === "number" ? Number.isFinite(value) : typeof value === "string" && /^-?\d{1,18}(?:\.\d+)?$/.test(value);

/** The sample data with one value set. In a list of rows the first row gets it, which is the one a field shows. */
export function withSampleValue(data: Row, path: string, value: unknown): Row {
  const set = (current: unknown, [segment, ...rest]: string[]): unknown => {
    if (segment === undefined) return value;
    if (Array.isArray(current)) return [set(current[0], [segment, ...rest]), ...current.slice(1)];
    const record = typeof current === "object" && current !== null ? current as Row : {};
    return { ...record, [segment]: set(record[segment], rest) };
  };
  return set(data, path.split(".")) as Row;
}
