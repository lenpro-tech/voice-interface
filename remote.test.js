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
