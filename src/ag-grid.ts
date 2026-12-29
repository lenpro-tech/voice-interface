import type { TableTarget, Filter } from "./table.js";
type Grid = {
  getFilterModel(): Record<string, unknown>;
  setFilterModel(model: Record<string, unknown>): void;
  getColumn(id: string): unknown;
};

export function agGrid(api: Grid): TableTarget {
  return {
    read: () =>
      Object.entries(api.getFilterModel()).map(([id, value]) => ({
        id,
        value,
      })),
    write(filters: Filter[]) {
      const entries = filters.map(({ id, value }) => {
        if (!api.getColumn(id)) throw Error("Unknown column: " + id);
        if (typeof value === "string")
          return [id, { filterType: "text", type: "equals", filter: value }];
        if (Array.isArray(value))
          return [
            id,
            {
              filterType: "number",
              type: "inRange",
              filter: value[0],
              filterTo: value[1],
            },
          ];
        return [id, value];
      });
      api.setFilterModel(Object.fromEntries(entries));
    },
  };
}
