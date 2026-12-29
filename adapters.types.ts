import type { Table } from "@tanstack/table-core";
import type { GridApi } from "ag-grid-community";
import type { Api } from "datatables.net";
import { tanstack } from "./src/tanstack.js";
import { agGrid } from "./src/ag-grid.js";
import { dataTables } from "./src/datatables.js";

declare const table: Table<{ name: string }>;
declare const grid: GridApi;
declare const dataTable: Api<any>;
tanstack(table);
agGrid(grid);
dataTables(dataTable);
