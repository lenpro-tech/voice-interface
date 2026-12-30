import { listen } from "../src/browser.js";
import { sites } from "./copy.js";
const lang = document.documentElement.lang;
const c = sites[lang];
const listening = document.querySelector(".remote")
  ? lang === "ru"
    ? "Слушаю. Скажите «Найди парк»."
    : "Listening. Say “Find Park”."
  : c.listening;
const $ = (selector) => document.querySelector(selector);
const input = $("input"),
  mic = $("#mic"),
  status = $("#status");
let stopListening, router;
export function message(text) {
  status.textContent = text || (stopListening ? listening : c.note);
}
export function stop() {
  stopListening?.();
  stopListening = undefined;
  router?.reset();
  mic.lastElementChild.textContent = c.mic;
  mic.setAttribute("aria-pressed", "false");
  message("");
}
export function bindControls(voice, search) {
  router = voice;
  async function execute(text, spoken = false) {
    if (!text.trim()) return;
    message("");
    if (await voice.dispatch(text)) input.value = text;
    else if (!spoken) await search(text);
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
      () => message(listening),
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
  $("#copy").onclick = async () => {
    await navigator.clipboard.writeText($("code").textContent);
    $("#copy").textContent = c.copied;
    setTimeout(() => ($("#copy").textContent = c.copy), 1600);
  };
}
