import type { Command } from "./index.js";
import { clean } from "./text.js";
import { matchFilters, type Schema } from "./filters.js";

export type Column = {
  id: string;
  label: string;
  aliases?: string[];
  sortable?: boolean;
  sortLabel?: string;
  example?: string;
} & (
  | { type: "text"; searchable?: boolean }
  | { type: "enum"; values: Record<string, string[]> }
  | {
      type: "number";
      filterLabel?: string;
      min?: number;
      max?: number;
      units?: Record<string, number>;
    }
);

export type TableMetadata = { language: "ru" | "en"; columns: Column[] };
export type TableQuery = {
  search: string;
  filters: Record<string, string | [number, number]>;
  sort?: { id: string; direction: "asc" | "desc" };
  page: number;
  pageSize: number;
};
export type TablePage<Row> = { rows: Row[]; total: number };

const quantities: Record<string, number> = {
  одного: 1,
  двух: 2,
  трех: 3,
  четырех: 4,
  пяти: 5,
  шести: 6,
  семи: 7,
  восьми: 8,
  девяти: 9,
  десяти: 10,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};
const languages = {
  ru: {
    language: "ru",
    find: "найди",
    show: "покажи",
    filter: "отфильтруй",
    sort: "сортируй по",
    sortAlt: "отсортируй по",
    join: "и",
    asc: "по возрастанию",
    desc: "по убыванию",
    min: "от",
    max: "до",
    otherBounds: [],
    reset: "сбрось фильтры",
    next: "следующая страница",
    back: "предыдущая страница",
    ignore: ["в", "на", "и", "с", "по", "мне"],
    blocked: ["не", "без", "или", "кроме"],
  },
  en: {
    language: "en",
    find: "find",
    show: "show",
    filter: "filter",
    sort: "sort by",
    sortAlt: "order by",
    join: "and",
    asc: "ascending",
    desc: "descending",
    min: "from",
    max: "up to",
    otherBounds: ["under", "below"],
    reset: "reset filters",
    next: "next page",
    back: "previous page",
    ignore: ["in", "on", "and", "with", "by", "me"],
    blocked: ["not", "without", "or", "except"],
  },
};

function quote(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function numberMapping(
  column: Extract<Column, { type: "number" }>,
  words: typeof languages.en,
  names: string[],
  implicitUnits: Set<string>,
  numbers: Extract<Column, { type: "number" }>[],
) {
  const units = Object.fromEntries(
    Object.entries(column.units ?? {}).map(([key, factor]) => [
      clean(key),
      factor,
    ]),
  );
  const suffix = Object.keys(units)
    .sort((a, b) => b.length - a.length)
    .map(quote)
    .join("|");
  const field = names.map(quote).join("|");
  const quantity = Object.keys(quantities).join("|");
  const amount =
    words.language === "en"
      ? "(?:\\d{1,3}(?:,\\d{3})+|\\d+(?:\\.\\d+)?|(?:" +
        quantity +
        ")(?: thousand)?)"
      : "(?:\\d+(?:[.,]\\d+)?|" + quantity + ")";
  const maximum = [words.max, ...words.otherBounds].join("|");
  const bound = "(" + words.min + "|" + maximum + ") (" + amount + ")";
  const explicit = new RegExp(
    "(?:^| )(?:" +
      field +
      ") " +
      bound +
      "(?: (" +
      (suffix || "(?!)") +
      "))?(?= |$)",
  );
  const implicit = new RegExp(
    "(?:^| )" + bound + "(?: (" + (suffix || "(?!)") + "))?(?= |$)",
  );
  return {
    label: column.label,
    parse(phrase: string) {
      const named = phrase.match(explicit);
      const match = named ?? phrase.match(implicit);
      if (!match || (!named && match[3] && !implicitUnits.has(match[3])))
        return;
      const raw = match[2];
      const number =
        (raw.endsWith(" thousand")
          ? quantities[raw.split(" ")[0]] * 1000
          : (quantities[raw] ??
            Number(
              words.language === "en"
                ? raw.replaceAll(",", "")
                : raw.replace(",", "."),
            ))) * (units[match[3]] ?? 1);
      if (!named && !match[3]) {
        const candidates = numbers.filter(
          (c) =>
            number >= (c.min ?? -Infinity) && number <= (c.max ?? Infinity),
        );
        if (candidates.length !== 1 || candidates[0] !== column) return;
      }
      const min = column.min ?? Number.MIN_SAFE_INTEGER;
      const max = column.max ?? Number.MAX_SAFE_INTEGER;
      const value: [number, number] =
        match[1] === words.min ? [number, max] : [min, number];
      if (number < min || number > max) return;
      return { match: match[0], value };
    },
  };
}

export function createRemoteTable<Row>(
  metadata: TableMetadata,
  options: {
    pageSize?: number;
    request: (
      query: TableQuery,
      signal: AbortSignal,
    ) => Promise<TablePage<Row>>;
    onPage: (page: TablePage<Row>, query: TableQuery) => void;
    onUnresolved?: () => void;
    onError?: (error: unknown) => void;
  },
) {
  const words = languages[metadata.language];
  const schema: Schema = Object.create(null);
  const fields = new Set<string>();
  const examples: string[] = [];
  const sorting: string[] = [];
  const sortPhrases = new Map<string, NonNullable<TableQuery["sort"]>>();
  const numbers = metadata.columns.filter(
    (column): column is Extract<Column, { type: "number" }> =>
      column.type === "number",
  );
  const unitCounts = new Map<string, number>();
  for (const column of metadata.columns) {
    if (column.type !== "number") continue;
    for (const unit of Object.keys(column.units ?? {}).map(clean))
      unitCounts.set(unit, (unitCounts.get(unit) ?? 0) + 1);
  }
  const implicitUnits = new Set(
    [...unitCounts].filter(([, count]) => count === 1).map(([unit]) => unit),
  );
  const commands: Command[] = [];
  const pageSize = options.pageSize ?? 10;
  if (!Number.isInteger(pageSize) || pageSize < 1)
    throw Error("Invalid page size");
  const initial: TableQuery = { page: 1, pageSize, search: "", filters: {} };
  let query = initial;
  let total = 0;
  let active: AbortController | undefined;

  async function load(next: TableQuery) {
    active?.abort();
    const request = new AbortController();
    active = request;
    query = next;
    try {
      const result = await options.request(next, request.signal);
      if (request.signal.aborted) return;
      total = result.total;
      options.onPage(result, next);
    } catch (error) {
      if (request.signal.aborted) return;
      if (options.onError) options.onError(error);
      else throw error;
    }
  }
  function update(change: Partial<TableQuery>) {
    return load({ ...query, page: 1, ...change });
  }
  function sort(id: string, direction: "asc" | "desc" = "asc") {
    if (!metadata.columns.some((column) => column.id === id && column.sortable))
      throw Error("Unknown sort column");
    return update({ sort: { id, direction } });
  }
  for (const column of metadata.columns) {
    const names = [
      ...new Set(
        [
          column.label,
          ...(column.aliases ?? []),
          column.sortLabel,
          column.type === "number" ? column.filterLabel : undefined,
        ]
          .filter((name): name is string => !!name)
          .map(clean),
      ),
    ].sort((a, b) => b.length - a.length);
    if (
      !column.id ||
      !clean(column.label) ||
      !names.every(Boolean) ||
      fields.has(column.id) ||
      ["__proto__", "constructor", "prototype"].includes(column.id)
    )
      throw Error("Invalid column metadata");
    fields.add(column.id);
    if (column.type === "text" && column.searchable && column.example)
      examples.push(words.find + " " + column.example);
    if (column.type === "enum") {
      schema[column.id] = {
        label: column.label,
        values: Object.fromEntries(
          Object.entries(column.values).map(([key, aliases]) => [
            key,
            [...aliases, ...names.map((name) => name + " " + key)],
          ]),
        ),
      };
      const value = Object.keys(column.values)[0];
      if (value) examples.push(words.show + " " + (column.example ?? value));
    }
    if (column.type === "number") {
      schema[column.id] = numberMapping(
        column,
        words,
        names,
        implicitUnits,
        numbers,
      );
      if (column.max !== undefined && column.min !== undefined) {
        const bound = Math.round((column.min + column.max) / 2);
        const unit = Object.entries(column.units ?? {}).find(
          ([, factor]) => factor > 1 && bound % factor === 0,
        );
        const label = column.filterLabel ?? column.label;
        examples.push(
          words.show +
            " " +
            label +
            " " +
            words.max +
            " " +
            (unit ? bound / unit[1] + " " + unit[0] : bound),
        );
      }
    }
    if (column.sortable) {
      const phrases = [words.sort, words.sortAlt].flatMap((prefix) =>
        names.map((name) => prefix + " " + name),
      );
      const ascending = [
        ...phrases,
        ...phrases.map((p) => p + " " + words.asc),
      ];
      const descending = phrases.map((p) => p + " " + words.desc);
      for (const phrase of ascending)
        sortPhrases.set(phrase, { id: column.id, direction: "asc" });
      for (const phrase of descending)
        sortPhrases.set(phrase, { id: column.id, direction: "desc" });
      commands.push(
        { phrases: ascending, run: () => sort(column.id) },
        { phrases: descending, run: () => sort(column.id, "desc") },
      );
      sorting.push(
        words.sort +
          " " +
          (column.sortLabel ?? column.label) +
          " " +
          words.desc,
      );
    }
  }
  const searchable = metadata.columns.some(
    (c) => c.type === "text" && c.searchable,
  );
  const operators = new Set([
    words.min,
    words.max.split(" ")[0],
    ...words.otherBounds,
    words.sort.split(" ")[0],
    words.sortAlt.split(" ")[0],
  ]);
  function search(text: string, allowText = true) {
    let phrase = clean(text);
    const change: Partial<TableQuery> = {};
    for (const [suffix, order] of sortPhrases) {
      if (phrase === suffix || phrase.endsWith(" " + suffix)) {
        change.sort = order;
        phrase = phrase.slice(0, -suffix.length).trim();
        if (phrase.endsWith(" " + words.join))
          phrase = phrase.slice(0, -words.join.length).trim();
        break;
      }
    }
    if (!phrase && change.sort) return update(change);
    const tokens = phrase.split(" ");
    if (tokens.some((token) => words.blocked.includes(token)))
      return options.onUnresolved?.();
    const result = matchFilters(phrase, schema, words.ignore);
    if (!result) return options.onUnresolved?.();
    const { filters, unknown } = result;
    if (unknown.length) {
      if (
        !allowText ||
        !searchable ||
        unknown.some((token) => operators.has(token))
      )
        return options.onUnresolved?.();
      change.search = filters.length ? unknown.join(" ") : phrase;
    }
    if (filters.length) {
      change.filters = { ...query.filters };
      for (const { id, value } of filters) {
        if (typeof value === "string") change.filters[id] = value;
        else if (Array.isArray(value))
          change.filters[id] = [value[0], value[1]];
      }
    }
    if (!filters.length && !change.search && !change.sort)
      return options.onUnresolved?.();
    return update(change);
  }
  function reset() {
    return update(initial);
  }
  function page(number: number) {
    if (
      !Number.isInteger(number) ||
      number < 1 ||
      number > Math.ceil(total / pageSize) ||
      number === query.page
    )
      return;
    return update({ page: number });
  }
  if (searchable)
    commands.push({
      phrases: [words.find],
      argument: true,
      run: (text) => search(text),
    });
  if (Object.keys(schema).length)
    commands.push({
      phrases: [words.show, words.filter],
      argument: true,
      run: (text) => search(text, false),
    });
  commands.push(
    { phrases: [words.reset], run: reset },
    { phrases: [words.next], run: () => page(query.page + 1) },
    { phrases: [words.back], run: () => page(query.page - 1) },
  );
  return {
    commands,
    examples: [...examples, ...sorting].map(
      (text) => text[0].toUpperCase() + text.slice(1),
    ),
    search,
    sort,
    page,
    reset,
    refresh: () => update(query),
    get query() {
      return query;
    },
    dispose() {
      active?.abort();
    },
  };
}
