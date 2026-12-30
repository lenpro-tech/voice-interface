import test from "node:test";
import assert from "node:assert/strict";
import { createVoice } from "./dist/index.js";
import { createRemoteTable } from "./dist/remote.js";
const metadata = {
  language: "ru",
  columns: [
    {
      id: "title",
      type: "text",
      label: "Название",
      searchable: true,
      example: "Маяк",
    },
    {
      id: "category",
      type: "enum",
      label: "Категория",
      values: { Книги: ["книг"] },
    },
    {
      id: "cost",
      type: "number",
      label: "Цена",
      aliases: ["цене"],
      min: 0,
      max: 10000,
      units: { тыс: 1000 },
      sortable: true,
    },
  ],
};
test("metadata generates working commands for an unrelated catalog", async () => {
  const requests = [];
  const table = createRemoteTable(metadata, {
    request: async (q) => {
      requests.push(q);
      return { total: 35, rows: [] };
    },
    onPage() {},
  });
  const voice = createVoice(table.commands);
  for (const command of table.examples)
    assert.ok(await voice.dispatch(command));
  await table.reset();
  await voice.dispatch("Найди маяк");
  await voice.dispatch("Следующая страница");
  assert.equal(table.query.page, 2);
  await voice.dispatch("Покажи категория книги");
  await voice.dispatch("Покажи цена до трех тыс");
  await voice.dispatch("Сортируй по цене по убыванию");
  assert.deepEqual(requests.at(-1), {
    search: "маяк",
    filters: { category: "Книги", cost: [0, 3000] },
    sort: { id: "cost", direction: "desc" },
    page: 1,
    pageSize: 10,
  });
  assert.equal(await voice.dispatch("Сортируй по названию"), false);
  await voice.dispatch("Покажи цена до 30 тыс");
  assert.equal(table.query.filters.cost[1], 3000);
});
test("latest query wins even if a transport ignores abort", async () => {
  const pending = [],
    rendered = [];
  const table = createRemoteTable(
    {
      language: "en",
      columns: [{ label: "Title", type: "text", id: "name", searchable: true }],
    },
    {
      request: (query, signal) =>
        new Promise((resolve) => pending.push({ resolve, signal })),
      onPage: ({ rows }) => rendered.push(rows),
    },
  );
  const first = table.refresh();
  const second = table.search("Park");
  await Promise.resolve();
  assert.equal(pending[0].signal.aborted, true);
  pending[1].resolve({ rows: ["Park"], total: 1 });
  pending[0].resolve({ rows: ["Old"], total: 1 });
  await Promise.all([first, second]);
  assert.deepEqual(rendered, [["Park"]]);
});

test("one Russian phrase sends one request with text, a category, a unit and a sort", async () => {
  const requests = [];
  const table = createRemoteTable(
    {
      language: "ru",
      columns: [
        metadata.columns[0],
        {
          id: "district",
          label: "Район",
          type: "enum",
          values: { Центр: ["центре"] },
        },
        {
          id: "price",
          label: "Цена",
          type: "number",
          min: 2000000,
          max: 14000000,
          units: { млн: 1000000, миллионов: 1000000 },
          sortable: true,
          sortLabel: "цене",
        },
      ],
    },
    {
      request: async (q) => {
        requests.push(q);
        return { total: 20, rows: [] };
      },
      onPage() {},
    },
  );
  const voice = createVoice(table.commands);
  await voice.dispatch("Найди парк в центре до 8 млн и отсортируй по цене");
  assert.equal(requests.length, 1);
  assert.deepEqual(requests[0], {
    page: 1,
    pageSize: 10,
    search: "парк",
    filters: { district: "Центр", price: [2000000, 8000000] },
    sort: { id: "price", direction: "asc" },
  });
  await voice.dispatch(
    "Найди парк в центре до восьми миллионов и отсортируй по цене по убыванию",
  );
  assert.equal(requests.length, 2);
  assert.equal(table.query.sort.direction, "desc");
  for (const phrase of [
    "найди парк в центре до 8",
    "найди парк до 8 млн и отсортируй по рейтингу",
    "найди парк не в центре",
  ])
    await voice.dispatch(phrase);
  assert.equal(requests.length, 2);
});
test("English commands infer unique units and reject ambiguous bounds", async () => {
  const requests = [];
  const table = createRemoteTable(
    {
      language: "en",
      columns: [
        { id: "name", label: "Name", type: "text", searchable: true },
        {
          id: "region",
          label: "Region",
          type: "enum",
          values: { Central: [] },
        },
        {
          id: "rent",
          label: "Rent",
          type: "number",
          units: { dollars: 1 },
          min: 500,
          max: 3500,
          sortable: true,
        },
        {
          id: "area",
          label: "Area",
          type: "number",
          units: { meters: 1 },
          min: 0,
          max: 120,
        },
        {
          id: "length",
          label: "Length",
          type: "number",
          units: { meters: 1 },
          min: 0,
          max: 120,
        },
      ],
    },
    {
      request: async (q) => {
        requests.push(q);
        return { total: 20, rows: [] };
      },
      onPage() {},
    },
  );
  const voice = createVoice(table.commands);
  await voice.dispatch(
    "Find Park in Central under 2000 dollars and sort by rent descending",
  );
  assert.deepEqual(requests, [
    {
      search: "park",
      filters: { region: "Central", rent: [500, 2000] },
      sort: { id: "rent", direction: "desc" },
      page: 1,
      pageSize: 10,
    },
  ]);
  for (const amount of ["2,000", "two thousand"]) {
    await voice.dispatch(
      "Find Park in Central up to " + amount + " and sort by rent",
    );
    assert.equal(table.query.filters.rent[1], 2000);
    assert.equal(table.query.sort.direction, "asc");
  }
  assert.equal(requests.length, 3);
  await voice.dispatch("Find Park up to 50");
  await voice.dispatch("Find Park up to 50 meters");
  assert.equal(requests.length, 3);
  await voice.dispatch("Show area up to 50 meters and sort by rent");
  assert.equal(requests.length, 4);
  assert.equal(table.query.filters.area[1], 50);
  assert.equal(table.query.sort.direction, "asc");
});
