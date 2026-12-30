import { createVoice } from "../src/index.ts";
import { createRemoteTable } from "../src/remote.ts";
import { bindControls, message, stop } from "./controls.js";
import { sites } from "./copy.js";

const lang = document.documentElement.lang;
const c = sites[lang];

const ru = lang === "ru";
const $ = (selector) => document.querySelector(selector);
const endpoint = (action) => "/api/voice-table/" + action + "?lang=" + lang;
const money = new Intl.NumberFormat(c.locale, {
  style: "currency",
  currency: c.money,
  maximumFractionDigits: 0,
});
const error = () =>
  message(
    ru
      ? "Сервер недоступен. Обновите страницу."
      : "Server unavailable. Reload the page.",
  );
async function api(action, init) {
  const response = await fetch(endpoint(action), init);
  if (!response.ok) throw Error("HTTP " + response.status);
  return response.json();
}
function button(text, run) {
  const el = document.createElement("button");
  el.textContent = text;
  el.onclick = run;
  return el;
}
async function start() {
  const metadata = await api("metadata");
  const { columns } = metadata;
  $("#metadata").textContent =
    "GET " + endpoint("metadata") + "\n" + JSON.stringify(metadata, null, 2);
  const table = createRemoteTable(metadata, {
    pageSize: 6,
    request(query, signal) {
      $("#request").textContent =
        "POST " + endpoint("search") + "\n" + JSON.stringify(query, null, 2);
      $(".results").setAttribute("aria-busy", "true");
      return api("search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(query),
        signal,
      });
    },
    onError() {
      $(".results").removeAttribute("aria-busy");
      error();
    },
    onUnresolved: () => message(c.unknown),
    onPage({ rows, total }, query) {
      $(".results").removeAttribute("aria-busy");
      const pages = Math.max(1, Math.ceil(total / query.pageSize));
      $("#page").textContent = query.page + " / " + pages;
      $("#prev").disabled = query.page === 1;
      $("#next").disabled = query.page >= pages;
      $("#count").textContent = total + " " + (ru ? "всего" : "total");
      $("#empty").hidden = !!rows.length;
      $("#empty").textContent = c.empty;
      $("tbody").replaceChildren(
        ...rows.map((row) => {
          const tr = document.createElement("tr");
          for (const { id } of columns) {
            const cell = tr.insertCell();
            cell.textContent =
              id === "price"
                ? money.format(row[id])
                : id === "area"
                  ? row[id] + " " + c.unit
                  : row[id];
          }
          return tr;
        }),
      );
      const format = (id, n) =>
        id === "price" ? money.format(n) : n + " " + c.unit;
      const active = [];
      if (query.search) active.push("«" + query.search + "»");
      for (const [id, value] of Object.entries(query.filters)) {
        const column = columns.find((col) => col.id === id);
        active.push(
          typeof value === "string"
            ? value
            : column.label +
                " " +
                (value[0] === column.min
                  ? c.upTo + " " + format(id, value[1])
                  : c.from + " " + format(id, value[0])),
        );
      }
      $("#filters").replaceChildren(
        ...active.map((text) =>
          Object.assign(document.createElement("span"), { textContent: text }),
        ),
      );
      for (const th of document.querySelectorAll("th")) {
        const direction =
          query.sort?.id === th.dataset.id ? query.sort.direction : null;
        th.setAttribute(
          "aria-sort",
          direction === "asc"
            ? "ascending"
            : direction === "desc"
              ? "descending"
              : "none",
        );
        th.querySelector("button").textContent =
          th.dataset.label +
          " " +
          (direction === "asc" ? "↑" : direction === "desc" ? "↓" : "↕");
      }
    },
  });
  for (const { id, label } of columns) {
    const th = document.createElement("th");
    th.dataset.id = id;
    th.dataset.label = label;
    th.append(
      button(label, () =>
        table.sort(
          id,
          table.query.sort?.id === id && table.query.sort.direction === "asc"
            ? "desc"
            : "asc",
        ),
      ),
    );
    $("thead tr").append(th);
  }
  const voice = createVoice(
    [
      ...table.commands,
      { phrases: [c.stopWord], run: stop },
      {
        phrases: [c.commands[2]],
        run: () => document.body.classList.toggle("dark"),
      },
      {
        phrases: [c.help],
        run: () => {
          $("details").open = true;
        },
      },
    ],
    { onPrompt: () => message(c.prompt) },
  );
  const examples = table.examples;
  const compound = ru
    ? "Найди парк в центре до 8 млн и отсортируй по цене"
    : "Find Park in Central up to 2000 dollars and sort by rent";
  const add = (parent, phrase) => {
    const el = document.createElement("button");
    el.dataset.command = phrase;
    el.textContent = phrase;
    parent.append(el);
  };
  const primary = $(".examples");
  const extra = $("details .examples");
  for (const phrase of [compound, ...examples.slice(0, 2), examples.at(-1)])
    add(primary, phrase);
  for (const phrase of [
    ...examples.slice(2, -1),
    ...table.commands
      .filter((command) => !command.argument && command.phrases.length === 1)
      .map((command) => command.phrases[0]),
    c.stopWord,
  ])
    add(extra, phrase);
  $("#prev").onclick = () => table.page(table.query.page - 1);
  $("#next").onclick = () => table.page(table.query.page + 1);
  $("#reset").onclick = () => {
    $("input").value = "";
    table.reset();
  };
  bindControls(voice, table.search);
  window.addEventListener("pagehide", () => table.dispose());
  await table.refresh();
}
start().catch(error);
