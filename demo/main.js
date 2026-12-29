import {
  createTable,
  getCoreRowModel,
  getFilteredRowModel,
} from "@tanstack/table-core";
import { createVoice } from "../src/index.ts";
import { createTableCommands } from "../src/table.ts";
import { tanstack, exact } from "../src/tanstack.ts";
import { listen } from "../src/browser.js";
import { ollama } from "../src/ollama.ts";
import { schema, ignore } from "./schema.js";

const $ = (selector) => document.querySelector(selector);
const input = $("input[type=search]"),
  mic = $("#mic"),
  status = $("#status"),
  dialog = $("dialog");
const classify = ollama(
  "type",
  "Определи тип квартиры. Если число комнат неизвестно, верни пустую строку. Примеры: две комнаты → Двушка, двумя комнатами → Двушка, трехкомнатное жильё → Трёшка, один район → пустая строка.",
);
// Replace this callback with a model endpoint or SDK integration.
const model = ({ phrase, fields }) =>
  classify(
    phrase,
    Object.fromEntries(
      Object.entries(fields).map(([id, field]) => [id, field.values]),
    ),
  );
const data = [
  ["Двушка", "Центр", 54, 7800000],
  ["Студия", "Юг", 28, 3800000],
  ["Двушка", "Север", 61, 7200000],
  ["Трёшка", "Центр", 89, 12500000],
  ["Однушка", "Север", 37, 4900000],
  ["Двушка", "Центр", 67, 9400000],
  ["Студия", "Центр", 34, 5400000],
  ["Однушка", "Юг", 41, 5200000],
].map(([type, district, area, price]) => ({ type, district, area, price }));
const table = createTable({
  data,
  columns: [
    { accessorKey: "type", filterFn: exact },
    { accessorKey: "district", filterFn: exact },
    { accessorKey: "price", filterFn: "inNumberRange" },
  ],
  state: { columnFilters: [] },
  onStateChange: () => {},
  renderFallbackValue: null,
  getCoreRowModel: getCoreRowModel(),
  getFilteredRowModel: getFilteredRowModel(),
  onColumnFiltersChange: (update) => {
    table.setOptions((options) => ({
      ...options,
      state: {
        ...options.state,
        columnFilters: update(options.state.columnFilters),
      },
    }));
    render();
  },
});
const price = (value) => value.toLocaleString("ru-RU") + " ₽";
function label({ id, value }) {
  if (id === "price")
    return value[0] ? "От " + price(value[0]) : "До " + price(value[1]);
  return schema[id].label + " · " + value;
}
function render() {
  const rows = table.getRowModel().rows;
  $("#count").textContent = "Найдено " + rows.length + " из " + data.length;
  $("tbody").replaceChildren(
    ...rows.map(({ original: r }) => {
      const row = document.createElement("tr");
      for (const value of [r.type, r.district, r.area + " м²", price(r.price)])
        row.insertCell().textContent = value;
      return row;
    }),
  );
  $("#chips").replaceChildren(
    ...table.getState().columnFilters.map((filter) => {
      const button = document.createElement("button");
      button.textContent = label(filter) + " ×";
      button.onclick = () =>
        table.getColumn(filter.id).setFilterValue(undefined);
      return button;
    }),
  );
}
let sequence = 0;
const hint = "Скажите «Покажи двушки в центре»";
let stopListening, timer;
function message(text) {
  status.textContent = text || (stopListening ? hint : "");
}
const filters = createTableCommands(tanstack(table), schema, {
  ignore,
  blocked: ["не", "без", "кроме", "или"],
  triggers: {
    search: ["покажи", "найди", "отфильтруй"],
    reset: ["сбрось фильтры", "покажи всё"],
    undo: ["отмени", "назад"],
    confirm: ["примени", "подтверждаю"],
    cancel: ["отмена", "не надо"],
  },
  model: (request) =>
    $("input[type=checkbox]").checked ? model(request) : Promise.resolve({}),
  onUnresolved: () => message("Уточните запрос. Например, «Двушка до 8 млн»."),
  onProposal: (proposal) => {
    dialog.querySelector("p").textContent = proposal.map(label).join(" · ");
    dialog.showModal();
  },
  onDismiss: () => dialog.close(),
});
const voice = createVoice(
  [
    ...filters.commands,
    { phrases: ["стоп", "выключи микрофон"], run: stop },
    {
      phrases: ["покажи команды", "помощь"],
      run: () => {
        $("details").open = true;
      },
    },
    {
      phrases: ["скрой команды"],
      run: () => {
        $("details").open = false;
      },
    },
  ],
  { onPrompt: () => message("Что найти?") },
);
function stop() {
  sequence++;
  stopListening?.();
  stopListening = undefined;
  voice.reset();
  filters.cancel();
  mic.textContent = "🎙 Включить голос";
  mic.setAttribute("aria-pressed", "false");
  message("");
}
function fail(error) {
  stop();
  message("Ошибка: " + error.message);
}
mic.onclick = () => {
  if (stopListening) {
    stop();
    return;
  }
  clearTimeout(timer);
  mic.textContent = "■ Выключить голос";
  mic.setAttribute("aria-pressed", "true");
  message("Загружаю распознавание речи…");
  stopListening = listen(
    async (text) => {
      const current = ++sequence;
      message("");
      try {
        if ((await voice.dispatch(text)) && current === sequence) {
          clearTimeout(timer);
          if (!dialog.open) input.value = text;
        }
      } catch (error) {
        fail(error);
      }
    },
    () => message("Слушаю. " + hint),
    fail,
  );
};
window.addEventListener("pagehide", stop);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stop();
});
$("#reset").onclick = () => {
  sequence++;
  clearTimeout(timer);
  voice.reset();
  filters.reset();
  input.value = "";
  message("");
};
dialog.querySelector("form").onsubmit = (event) => {
  event.preventDefault();
  if (event.submitter.value === "apply") filters.confirm();
  else filters.cancel();
};
dialog.oncancel = () => filters.cancel();
async function search() {
  sequence++;
  clearTimeout(timer);
  voice.reset();
  message("");
  try {
    if (!input.value.trim()) filters.reset();
    else await filters.search(input.value);
  } catch (error) {
    message("Ошибка обработки запроса. " + error.message);
  }
}
$("form").onsubmit = (event) => {
  event.preventDefault();
  search();
};
input.oninput = () => {
  sequence++;
  clearTimeout(timer);
  filters.cancel();
  timer = setTimeout(search, 450);
};
render();
