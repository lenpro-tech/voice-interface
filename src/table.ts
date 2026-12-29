import type { Command } from "./index.js";
import { resolveFilters, type Filter, type Schema } from "./filters.js";
export * from "./filters.js";

export type TableTarget = {
  read(): Filter[];
  write(filters: Filter[]): void;
};

export function matches(row: object, filters: Filter[]) {
  return filters.every(({ id, value }) => {
    const cell = Reflect.get(row, id);
    return Array.isArray(value)
      ? typeof cell === "number" && cell >= value[0] && cell <= value[1]
      : cell === value;
  });
}
export function filterRows<T extends object>(
  rows: T[],
  filters: Filter[],
): T[] {
  return rows.filter((row) => matches(row, filters));
}

export function vanilla<T extends object>(
  rows: T[],
  onChange: (rows: T[], filters: Filter[]) => void,
): TableTarget {
  let current: Filter[] = [];
  return {
    read: () => current,
    write(filters) {
      current = filters;
      onChange(filterRows(rows, filters), filters);
    },
  };
}

export function mergeFilters(current: Filter[], filters: Filter[]) {
  return [
    ...current.filter((f) => !filters.some((next) => next.id === f.id)),
    ...filters,
  ];
}

export function createTableCommands(
  target: TableTarget,
  schema: Schema,
  options: Parameters<typeof resolveFilters>[2] & {
    triggers: {
      search: string[];
      reset?: string[];
      undo?: string[];
      confirm?: string[];
      cancel?: string[];
    };
    onProposal?: (filters: Filter[]) => void;
    onUnresolved?: () => void;
    onDismiss?: () => void;
  },
) {
  const { triggers } = options;
  let previous: Filter[] | undefined;
  let pending: Filter[] | undefined;
  let revision = 0;
  function cancel() {
    revision++;
    if (pending) options.onDismiss?.();
    pending = undefined;
  }
  function apply(filters: Filter[]) {
    const current = target.read();
    target.write(mergeFilters(current, filters));
    previous = current;
  }
  async function search(query: string) {
    cancel();
    const request = revision;
    const result = await resolveFilters(query, schema, options).catch(
      (error) => {
        if (request === revision) throw error;
        return null;
      },
    );
    if (request !== revision) return;
    if (!result) return options.onUnresolved?.();
    if (result.suggested) {
      pending = result.filters;
      options.onProposal?.(pending);
    } else apply(result.filters);
  }
  function confirm() {
    if (!pending) return;
    const filters = pending;
    cancel();
    apply(filters);
  }
  function reset() {
    cancel();
    const current = target.read();
    target.write(current.filter((f) => !Object.hasOwn(schema, f.id)));
    previous = current;
  }
  function undo() {
    cancel();
    if (previous) {
      target.write(previous);
      previous = undefined;
    }
  }
  const commands: Command[] = [
    { phrases: triggers.search, argument: true, run: search },
    { phrases: triggers.reset ?? [], run: reset },
    { phrases: triggers.undo ?? [], run: undo },
    { phrases: triggers.confirm ?? [], run: confirm },
    { phrases: triggers.cancel ?? [], run: cancel },
  ];
  return { commands, search, reset, undo, confirm, cancel };
}
