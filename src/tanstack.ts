import { mergeFilters, type Filter, type TableTarget } from "./table.js";
type State = { columnFilters: Filter[] };
type Table = {
  getColumn(id: string): { getCanFilter(): boolean } | undefined;
  setColumnFilters(filters: Filter[]): void;
} & ({ getState(): State } | { store: { state: State } });

export function tanstack(table: Table): TableTarget {
  return {
    read: () =>
      ("getState" in table ? table.getState() : table.store.state)
        .columnFilters,
    write(filters) {
      if (!filters.every((f) => table.getColumn(f.id)?.getCanFilter()))
        throw Error("Unknown or disabled column");
      table.setColumnFilters(filters);
    },
  };
}
export function applyFilters(table: Table, filters: Filter[]) {
  const target = tanstack(table);
  if (!filters.every((f) => table.getColumn(f.id)?.getCanFilter()))
    throw Error("Unknown or disabled column");
  table.setColumnFilters(mergeFilters(target.read(), filters));
}
export function exact(
  row: { getValue(id: string): unknown },
  id: string,
  value: unknown,
) {
  return row.getValue(id) === value;
}
