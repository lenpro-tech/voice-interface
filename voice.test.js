import test from "node:test";
import assert from "node:assert/strict";
import { resolveFilters, applyFilters } from "./dist/index.js";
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
    getColumn: (id) => ({ getCanFilter: () => id === "type" }),
    setColumnFilters: (fn) => {
      filters = fn(filters);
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
