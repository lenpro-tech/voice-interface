import { createVoice } from "../src/index.ts";
import { createTableCommands, vanilla } from "../src/table.ts";
import { listen } from "../src/browser.js";
import { schema, ignore, english } from "./schema.js";
import { sites } from "./copy.js";

const lang = document.documentElement.lang;
const ru = lang === "ru";
const c = sites[lang];
const $ = (selector) => document.querySelector(selector);
const mapped = ru ? schema : english;
const types = Object.keys(mapped.type.values),
  districts = Object.keys(mapped.district.values);
const rows = [
  [2, 0, 54, 7800000, 1850],
  [0, 2, 28, 3800000, 950],
  [2, 1, 61, 7200000, 1700],
  [3, 0, 89, 12500000, 3200],
  [1, 1, 37, 4900000, 1200],
  [2, 0, 67, 9400000, 2400],
  [0, 0, 34, 5400000, 1450],
  [1, 2, 41, 5200000, 1300],
].map(([type, district, area, price, rent], id) => ({
  id,
  type: types[type],
  district: districts[district],
  area,
  price: ru ? price : rent,
}));
const money = new Intl.NumberFormat(c.locale, {
  style: "currency",
  currency: c.money,
  maximumFractionDigits: 0,
});
const favorites = new Set([0, 4]);
let visible = rows,
  onlySaved = false,
  sort = 0,
  stopListening;
const status = $("#status"),
  input = $("input"),
  mic = $("#mic");
function message(text) {
  status.textContent = text || (stopListening ? c.listening : c.note);
}
function render() {
  const list = visible.filter((row) => !onlySaved || favorites.has(row.id));
  if (sort) list.sort((a, b) => sort * (a.price - b.price));
  $("#saved-count").textContent = favorites.size;
  $("#saved").setAttribute("aria-pressed", onlySaved);
  $("#all").setAttribute("aria-pressed", !onlySaved);
  $("#count").textContent =
    list.length +
    " " +
    c.count +
    " " +
    (onlySaved ? favorites.size : rows.length);
  $("#sort span").textContent = sort === 1 ? "↑" : sort === -1 ? "↓" : "↕";
  $("#empty").hidden = !!list.length;
  $("#empty").textContent = onlySaved && !favorites.size ? c.noSaved : c.empty;
  $("tbody").replaceChildren(
    ...list.map((row) => {
      const tr = document.createElement("tr");
      for (const value of [
        row.type,
        row.district,
        row.area + " " + c.unit,
        money.format(row.price),
      ])
        tr.insertCell().textContent = value;
      const star = document.createElement("button");
      const saved = favorites.has(row.id);
      star.className = "star";
      star.textContent = saved ? "★" : "☆";
      star.setAttribute("aria-label", saved ? c.remove : c.save);
      star.setAttribute("aria-pressed", saved);
      star.onclick = () => {
        if (saved) favorites.delete(row.id);
        else favorites.add(row.id);
        render();
      };
      tr.insertCell().append(star);
      return tr;
    }),
  );
  $("#filters").replaceChildren(
    ...target.read().map(({ id, value }) => {
      const button = document.createElement("button");
      const text =
        id === "price"
          ? value[0]
            ? c.from + " " + money.format(value[0])
            : c.upTo + " " + money.format(value[1])
          : value;
      button.textContent = text + " ×";
      button.onclick = () =>
        target.write(target.read().filter((f) => f.id !== id));
      return button;
    }),
  );
}
function view(saved) {
  onlySaved = saved;
  render();
}
const target = vanilla(rows, (result) => {
  visible = result;
  render();
});
const filters = createTableCommands(target, mapped, {
  ignore: ru
    ? ignore
    : [
        "me",
        "the",
        "a",
        "and",
        "in",
        "with",
        "for",
        "apartments",
        "apartment",
        "of",
        "dollars",
        "per",
        "month",
        "rent",
      ],
  blocked: ru
    ? ["не", "без", "или", "кроме"]
    : ["not", "without", "or", "except"],
  triggers: {
    search: ru ? ["покажи", "найди", "отфильтруй"] : ["show", "find", "filter"],
    undo: [c.undo],
    reset: ru ? ["сбрось фильтры"] : ["reset filters"],
  },
  onUnresolved: () => message(c.unknown),
});
function reset() {
  onlySaved = false;
  sort = 0;
  filters.reset();
  message("");
}
function stop() {
  stopListening?.();
  stopListening = undefined;
  voice.reset();
  mic.lastElementChild.textContent = c.mic;
  mic.setAttribute("aria-pressed", "false");
  message("");
}
const voice = createVoice(
  [
    ...filters.commands,
    {
      phrases: [c.commands[1], ...(ru ? ["покажи избранное"] : ["show saved"])],
      run: () => view(true),
    },
    {
      phrases: [c.commands[2], ...(ru ? ["переключи тему"] : ["change theme"])],
      run: () => document.body.classList.toggle("dark"),
    },
    { phrases: [c.commands[3]], run: reset },
    {
      phrases: [c.sort],
      run: () => {
        sort = 1;
        render();
      },
    },
    {
      phrases: [c.help],
      run: () => {
        $("details").open = true;
      },
    },
    { phrases: [c.stopWord], run: stop },
  ],
  { onPrompt: () => message(c.prompt) },
);
async function execute(text, spoken = false) {
  if (!text.trim()) return;
  message("");
  if (await voice.dispatch(text)) input.value = text;
  else if (!spoken) await filters.search(text);
}
mic.onclick = () => {
  if (stopListening) {
    stop();
    return;
  }
  mic.setAttribute("aria-pressed", "true");
  mic.lastElementChild.textContent = c.stop;
  message(c.loading);
  stopListening = listen(
    (text) => execute(text, true),
    () => message(c.listening),
    () => {
      stop();
      message(c.error);
    },
    { language: lang },
  );
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stop();
});
window.addEventListener("pagehide", stop);
$("form").onsubmit = (event) => {
  event.preventDefault();
  execute(input.value);
};
for (const button of document.querySelectorAll("[data-command]"))
  button.onclick = () => execute(button.dataset.command);
$("#reset").onclick = () => {
  input.value = "";
  reset();
};
$("#saved").onclick = () => view(true);
$("#all").onclick = () => view(false);
$("#sort").onclick = () => {
  sort = sort === 1 ? -1 : 1;
  render();
};
$("#copy").onclick = async () => {
  await navigator.clipboard.writeText($("code").textContent);
  $("#copy").textContent = c.copied;
  setTimeout(() => ($("#copy").textContent = c.copy), 1600);
};
render();
