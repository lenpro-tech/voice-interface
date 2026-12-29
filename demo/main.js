import {
  createTable,
  getCoreRowModel,
  getFilteredRowModel,
} from "@tanstack/table-core";
import { resolveFilters, applyFilters, exact } from "../src/index.ts";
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
$("#reset").onclick = () => {
  table.resetColumnFilters(true);
  status.textContent = "";
  input.value = "";
};
let pending;
dialog.onclose = () => {
  if (dialog.returnValue === "apply") applyFilters(table, pending);
};
async function search() {
  status.textContent = "Обработка запроса…";
  try {
    const result = await resolveFilters(input.value, schema, {
      model: $("input[type=checkbox]").checked ? model : undefined,
      ignore,
      blocked: ["не", "без", "кроме", "или"],
    });
    status.textContent = "";
    if (!result) {
      status.textContent = "Уточните запрос. Например, «Двушка до 8 млн».";
      return;
    }
    if (result.suggested) {
      pending = result.filters;
      dialog.returnValue = "";
      dialog.querySelector("p").textContent = pending.map(label).join(" · ");
      dialog.showModal();
    } else applyFilters(table, result.filters);
  } catch (error) {
    status.textContent = "Ошибка обработки запроса. " + error.message;
  }
}
function busy(value) {
  input.disabled = value;
  mic.disabled = value;
  $("form .primary").disabled = value;
  $("#reset").disabled = value;
}
$("form").onsubmit = async (event) => {
  event.preventDefault();
  busy(true);
  await search();
  busy(false);
};
let worker, recorder;
async function transcribe(pcm) {
  worker ??= new Worker(new URL("./worker.js", import.meta.url), {
    type: "module",
  });
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) =>
      data.error ? reject(Error(data.error)) : resolve(data.text);
    worker.onerror = (event) => {
      worker.terminate();
      worker = null;
      reject(Error(event.message));
    };
    worker.postMessage(pcm, [pcm.buffer]);
  });
}
mic.onclick = async () => {
  if (recorder) {
    recorder.stop();
    return;
  }
  busy(true);
  let stream, context;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recorder = new MediaRecorder(stream);
    const chunks = [];
    recorder.ondataavailable = (event) => chunks.push(event.data);
    const stopped = new Promise((resolve, reject) => {
      recorder.onstop = resolve;
      recorder.onerror = reject;
    });
    recorder.start();
    mic.disabled = false;
    mic.textContent = "■ Остановить";
    status.textContent = "Слушаю… До 15 секунд";
    const timer = setTimeout(() => recorder?.stop(), 15000);
    try {
      await stopped;
    } finally {
      clearTimeout(timer);
    }
    stream.getTracks().forEach((track) => track.stop());
    mic.disabled = true;
    mic.textContent = "🎙 Записать";
    status.textContent =
      "Распознаю речь… При первом запуске загружается модель.";
    context = new AudioContext({ sampleRate: 16000 });
    const audio = await context.decodeAudioData(
      await new Blob(chunks).arrayBuffer(),
    );
    input.value = await transcribe(audio.getChannelData(0));
    await search();
  } catch (error) {
    status.textContent = "Ошибка записи или распознавания. " + error.message;
  } finally {
    stream?.getTracks().forEach((track) => track.stop());
    context?.close();
    recorder = null;
    mic.textContent = "🎙 Записать";
    busy(false);
  }
};
render();
