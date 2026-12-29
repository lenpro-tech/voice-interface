import type {
  Table,
  RowData,
  ColumnFiltersState,
  FilterFn,
} from "@tanstack/table-core";

export type Mapping =
  | { label: string; values: Record<string, string[]> }
  | {
      label: string;
      parse: (
        phrase: string,
      ) => { value: [number, number]; match: string } | undefined;
    };
export type Schema = Record<string, Mapping>;
export type ModelRequest = {
  phrase: string;
  fields: Record<string, { label: string; values: string[] }>;
};
export type ModelAdapter = (request: ModelRequest) => Promise<unknown>;
export type Suggest = (
  phrase: string,
  choices: Record<string, string[]>,
) => Promise<unknown>;
const clean = (s: string) =>
  s
    .toLowerCase()
    .replaceAll("ё", "е")
    .replace(/[^\p{L}\d.,]+/gu, " ")
    .replace(/[,.](?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export async function resolveFilters(
  input: string,
  schema: Schema,
  {
    model,
    suggest,
    ignore = [],
    blocked = [],
  }: {
    model?: ModelAdapter;
    suggest?: Suggest;
    ignore?: string[];
    blocked?: string[];
  } = {},
) {
  if (model && suggest) throw new Error("Provide either model or suggest");
  const adapter: ModelAdapter | undefined =
    model ??
    (suggest &&
      (({ phrase, fields }) =>
        suggest(
          phrase,
          Object.fromEntries(
            Object.entries(fields).map(([id, field]) => [id, field.values]),
          ),
        )));
  const phrase = clean(input);
  if (!phrase) return null;
  let rest = " " + phrase + " ";
  const filters: ColumnFiltersState = [];
  const choices: Record<string, string[]> = {};
  for (const [id, mapping] of Object.entries(schema)) {
    if ("parse" in mapping) {
      const range = mapping.parse(phrase);
      if (range) {
        if (
          !range.value.every(Number.isFinite) ||
          range.value[0] > range.value[1]
        )
          return null;
        rest = rest.replace(range.match, " ");
        filters.push({ id, value: range.value });
      }
      continue;
    }
    choices[id] = Object.keys(mapping.values);
    const matches = new Set<string>();
    for (const [value, aliases] of Object.entries(mapping.values)) {
      for (const alias of [value, ...aliases]) {
        const token = " " + clean(alias) + " ";
        if (token.length > 2 && (" " + phrase + " ").includes(token)) {
          matches.add(value);
          rest = rest.replaceAll(token, " ");
        }
      }
    }
    if (matches.size > 1) return null;
    if (matches.size) filters.push({ id, value: [...matches][0] });
  }
  const unknown = rest
    .trim()
    .split(/\s+/)
    .filter((word) => word && !ignore.includes(word));
  if (!unknown.length && filters.length) return { filters, suggested: false };
  if (
    !unknown.length ||
    !adapter ||
    unknown.some((word) => blocked.includes(word)) ||
    /[0-9]/.test(rest)
  )
    return null;
  for (const filter of filters) delete choices[filter.id];
  if (!Object.keys(choices).length) return null;
  const unmatched = unknown.join(" ");
  const result = await adapter({
    phrase: unmatched,
    fields: Object.fromEntries(
      Object.entries(choices).map(([id, values]) => [
        id,
        { label: schema[id].label, values: [...values] },
      ]),
    ),
  });
  if (!result || typeof result !== "object" || Array.isArray(result))
    return null;
  let added = false;
  for (const [id, value] of Object.entries(result)) {
    if (
      !Object.hasOwn(choices, id) ||
      typeof value !== "string" ||
      !choices[id].includes(value)
    )
      return null;
    filters.push({ id, value });
    added = true;
  }
  return added ? { filters, suggested: true } : null;
}

export function applyFilters<T extends RowData>(
  table: Table<T>,
  filters: ColumnFiltersState,
) {
  if (!filters.every((f) => table.getColumn(f.id)?.getCanFilter()))
    throw Error("Unknown or disabled column");
  table.setColumnFilters((previous) => [
    ...previous.filter((f) => !filters.some((next) => next.id === f.id)),
    ...filters,
  ]);
}

export const exact: FilterFn<RowData> = (row, id, value) =>
  row.getValue(id) === value;
