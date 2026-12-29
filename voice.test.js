import test from "node:test";
import assert from "node:assert/strict";
import { resolveFilters } from "./dist/table.js";
import { applyFilters } from "./dist/tanstack.js";
import { schema, ignore } from "./demo/schema.js";
const options = { ignore, blocked: ["не", "без", "кроме", "или"] };
test("Russian aliases and price bounds", async () => {
  for (const phrase of [
    "Покажи двухкомнатные квартиры до восьми миллионов.",
    "Двушка до 8 млн",
    "двухкомнатная квартира до 8,0 млн",
  ]) {
    assert.deepEqual(await resolveFilters(phrase, schema, options), {
      filters: [
        { id: "type", value: "Двушка" },
        { id: "price", value: [0, 8000000] },
      ],
      suggested: false,
    });
  }
});
test("unresolved or contradictory conditions do not apply", async () => {
  for (const phrase of [
    "двушка или студия",
    "двушка с балконом",
    "двушка до 8",
    "не двушка",
    "двушка до 8 млн от 5 млн",
    "",
  ]) {
    assert.equal(await resolveFilters(phrase, schema, options), null);
  }
});
test("model can only suggest known values for unresolved fields", async () => {
  const phrase = "жильё с двумя комнатами в центре";
  for (const result of [
    { district: "Юг" },
    { type: "Дача" },
    { price: 42 },
    { unknown: "x" },
    {},
  ]) {
    assert.equal(
      await resolveFilters(phrase, schema, {
        ...options,
        suggest: async () => result,
      }),
      null,
    );
  }
  const result = await resolveFilters(phrase, schema, {
    ...options,
    suggest: async () => ({ type: "Двушка" }),
  });
  assert.deepEqual(result, {
    suggested: true,
    filters: [
      { id: "district", value: "Центр" },
      { id: "type", value: "Двушка" },
    ],
  });
});
test("update touched columns only", () => {
  let filters = [
    { id: "area", value: [40, 60] },
    { id: "type", value: "Студия" },
  ];
  const table = {
    getState: () => ({ columnFilters: filters }),
    getColumn: (id) => ({ getCanFilter: () => id === "type" }),
    setColumnFilters: (fn) => {
      filters = fn;
    },
  };
  applyFilters(table, [{ id: "type", value: "Двушка" }]);
  assert.deepEqual(filters, [
    { id: "area", value: [40, 60] },
    { id: "type", value: "Двушка" },
  ]);
  assert.throws(() => applyFilters(table, [{ id: "price", value: 1 }]));
});
test("provider-neutral adapter receives only unresolved fields and proposes multiple values", async () => {
  const result = await resolveFilters(
    "жильё с двумя комнатами возле парка до 8 млн",
    schema,
    {
      ...options,
      model: async (request) => {
        assert.equal(request.phrase, "жилье с двумя комнатами возле парка");
        assert.deepEqual(Object.keys(request.fields), ["type", "district"]);
        assert.equal(request.fields.type.label, "Тип");
        assert.ok(request.fields.type.values.includes("Двушка"));
        return { type: "Двушка", district: "Север" };
      },
    },
  );
  assert.deepEqual(result, {
    suggested: true,
    filters: [
      { id: "price", value: [0, 8000000] },
      { id: "type", value: "Двушка" },
      { id: "district", value: "Север" },
    ],
  });
});
test("adapter cannot change resolved fields or bypass local checks", async () => {
  const model = async () => ({ type: "Студия", district: "Юг" });
  assert.equal(
    await resolveFilters("двушка рядом с парком", schema, {
      ...options,
      model,
    }),
    null,
  );
  const fail = async () => assert.fail("Unexpected model call");
  for (const input of ["двушка", "не двушка", "до 8", ""]) {
    await resolveFilters(input, schema, { ...options, model: fail });
  }
});

import { createVoice } from "./dist/index.js";
import { createTableCommands, vanilla } from "./dist/table.js";
test("voice triggers are anchored and exact actions win over search", async () => {
  const calls = [];
  const voice = createVoice([
    {
      phrases: ["покажи", "найди"],
      argument: true,
      run: (query) => calls.push(query),
    },
    { phrases: ["покажи команды"], run: () => calls.push("help") },
  ]);
  assert.equal(await voice.dispatch("Давай покажи двушку"), false);
  assert.equal(await voice.dispatch("покажите двушку"), false);
  await voice.dispatch("Покажи команды!");
  await voice.dispatch("Найди");
  await voice.dispatch("Двушку в центре");
  await voice.dispatch("Покажи студию");
  assert.deepEqual(calls, ["help", "двушку в центре", "студию"]);
  assert.throws(() => createVoice([{ phrases: ["Все", "Всё"], run() {} }]));
});
test("a standalone trigger expires or can be cancelled", async () => {
  let called = false;
  const voice = createVoice(
    [
      {
        phrases: ["найди"],
        argument: true,
        run: () => {
          called = true;
        },
      },
    ],
    { waitMs: 0 },
  );
  await voice.dispatch("найди");
  await new Promise((resolve) => setTimeout(resolve, 5));
  await voice.dispatch("двушку");
  await voice.dispatch("найди");
  voice.reset();
  await voice.dispatch("двушку");
  assert.equal(called, false);
});
test("voice filters support undo, reset, confirmation and stale-model cancellation", async () => {
  const target = vanilla([], () => {});
  let resolve;
  const table = createTableCommands(target, schema, {
    ...options,
    triggers: {
      search: ["покажи"],
      undo: ["отмени"],
      reset: ["сбрось"],
      confirm: ["примени"],
    },
    model: () =>
      new Promise((done) => {
        resolve = done;
      }),
  });
  const voice = createVoice(table.commands);
  await voice.dispatch("покажи двушку");
  await voice.dispatch("покажи в центре");
  await voice.dispatch("отмени");
  assert.deepEqual(target.read(), [{ id: "type", value: "Двушка" }]);
  const outdated = voice.dispatch("покажи жильё");
  await voice.dispatch("сбрось");
  resolve({ type: "Студия" });
  await outdated;
  await voice.dispatch("примени");
  assert.deepEqual(target.read(), []);
  const proposal = voice.dispatch("покажи жильё");
  resolve({ type: "Студия" });
  await proposal;
  assert.deepEqual(target.read(), []);
  await voice.dispatch("примени");
  assert.deepEqual(target.read(), [{ id: "type", value: "Студия" }]);
});
