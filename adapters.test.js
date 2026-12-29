import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import * as v8 from "@tanstack/table-core";
import * as v9 from "tanstack9";
import { storeReactivityBindings } from "tanstack9/store-reactivity-bindings";
import { tanstack, exact } from "./dist/tanstack.js";
import { agGrid } from "./dist/ag-grid.js";
import { dataTables } from "./dist/datatables.js";
import { vanilla } from "./dist/table.js";
const data = [
  { type: "A", price: 10 },
  { type: "A", price: 20 },
  { type: "B", price: 10 },
];
const filters = [
  { id: "type", value: "A" },
  { id: "price", value: [5, 15] },
];
const columns = [
  { accessorKey: "type", filterFn: exact },
  { accessorKey: "price", filterFn: "inNumberRange" },
];
test("vanilla rows", () => {
  let visible;
  const target = vanilla(data, (rows) => {
    visible = rows;
  });
  target.write(filters);
  assert.deepEqual(visible, [data[0]]);
  target.write([]);
  assert.deepEqual(visible, data);
});
test("TanStack v8 and v9", () => {
  const old = v8.createTable({
    data,
    columns,
    state: { columnFilters: [] },
    onColumnFiltersChange: (update) => {
      old.setOptions((options) => ({
        ...options,
        state: { columnFilters: update(options.state.columnFilters) },
      }));
    },
    getCoreRowModel: v8.getCoreRowModel(),
    getFilteredRowModel: v8.getFilteredRowModel(),
  });
  const latest = v9.constructTable({
    data,
    columns,
    features: v9.tableFeatures({
      coreReactivityFeature: storeReactivityBindings(),
      columnFilteringFeature: v9.columnFilteringFeature,
      filteredRowModel: v9.createFilteredRowModel(),
      filterFns: v9.filterFns,
    }),
  });
  for (const table of [old, latest]) {
    const target = tanstack(table);
    target.write(filters);
    assert.deepEqual(target.read(), filters);
    assert.equal(table.getRowModel().rows.length, 1);
    target.write([]);
    assert.equal(table.getRowModel().rows.length, 3);
  }
});
const { window } = new JSDOM("<div></div><table></table>", {
  pretendToBeVisual: true,
});
for (const key of [
  "window",
  "document",
  "HTMLElement",
  "DocumentFragment",
  "Node",
  "MutationObserver",
  "Element",
  "getComputedStyle",
  "Option",
])
  globalThis[key] = window[key];
test("AG Grid applies text and numeric models", async () => {
  const { createGrid, ModuleRegistry, AllCommunityModule } =
    await import("ag-grid-community");
  ModuleRegistry.registerModules([AllCommunityModule]);
  const api = createGrid(document.querySelector("div"), {
    defaultColDef: { cellDataType: false },
    columnDefs: [
      { field: "type", filter: "agTextColumnFilter" },
      { field: "price", filter: "agNumberColumnFilter" },
    ],
    rowData: data,
  });
  try {
    const target = agGrid(api);
    target.write(filters);
    assert.equal(api.getDisplayedRowCount(), 1);
    const snapshot = target.read();
    target.write([]);
    assert.equal(api.getDisplayedRowCount(), 3);
    target.write(snapshot);
    assert.equal(api.getDisplayedRowCount(), 1);
  } finally {
    api.destroy();
  }
});
test("DataTables keeps existing search when voice filters are cleared", async () => {
  const { default: DataTable } = await import("datatables.net");
  const api = new DataTable(document.querySelector("table"), {
    data,
    columns: [{ data: "type" }, { data: "price" }],
  });
  try {
    api.search("A").draw();
    const target = dataTables(api);
    target.write(filters);
    assert.equal(api.rows({ search: "applied" }).count(), 1);
    target.write([]);
    assert.equal(api.rows({ search: "applied" }).count(), 2);
  } finally {
    api.destroy();
  }
});
