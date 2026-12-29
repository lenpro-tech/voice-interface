import { matches, type TableTarget, type Filter } from "./table.js";
type DataTable = {
  search: {
    fixed(
      name: string,
      predicate: ((text: string, row: object) => boolean) | null,
    ): unknown;
  };
  draw(reset: boolean): unknown;
};

export function dataTables(api: DataTable): TableTarget {
  let active: Filter[] = [];
  return {
    read: () => active,
    write(filters) {
      api.search.fixed(
        "voice-interface",
        filters.length ? (_text, row) => matches(row, filters) : null,
      );
      active = filters;
      api.draw(false);
    },
  };
}
