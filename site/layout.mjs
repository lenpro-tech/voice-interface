import { sites, other } from "./copy.js";
const github = "https://github.com/lenpro-tech/voice-interface";
const logo =
  '<a class="brand" href="/"><span class="mark" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>Voice Interface</a>';
const escape = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
function demo(c, remote) {
  const ru = c === sites.ru;
  const sample = remote
    ? `import { createRemoteTable } from "voice-interface/remote"
import { createVoice } from "voice-interface"

const table = createRemoteTable(metadata, {
  request: fetchPage,
  onPage: render
})
const voice = createVoice(table.commands)
await table.refresh()`
    : `import { createVoice } from "voice-interface"

const voice = createVoice([
  { phrases: ["${c.code}"], run: openSaved }
])

await voice.dispatch("${c.code}")`;
  const action = (text) => `<button data-command="${text}">${text}</button>`;
  const modes = `<nav class="modes"><a href="/" ${remote ? "" : 'aria-current="page"'}>${ru ? "Локальная таблица" : "Local table"}</a><a href="/server.html" ${remote ? 'aria-current="page"' : ""}>${ru ? "Серверная таблица" : "Server table"}</a></nav>`;
  return `<main>
 <section class="hero"><div><h1>${c.title}</h1><p>${c.description}</p></div><img src="/wave.webp" width="1360" height="907" alt="" fetchpriority="high"></section>
 ${modes}
 <section id="demo" class="${remote ? "remote" : ""}" aria-label="${c.try}">
 <form><button type="button" id="mic" aria-pressed="false"><span class="mic" aria-hidden="true"></span><span>${c.mic}</span></button>
 <input type="text" aria-label="${c.placeholder}" placeholder="${c.placeholder}" autocomplete="off" spellcheck="false">
 <button class="send" aria-label="${c.send}">↵</button></form>
 <div class="examples"><span>${c.try}</span>${remote ? "" : c.commands.map(action).join("")}</div>
 <div id="status" role="status">${c.note}</div>
 <div class="results">
 <div class="toolbar">${remote ? `<button id="prev" aria-label="${ru ? "Предыдущая страница" : "Previous page"}">←</button><span id="page"></span><button id="next" aria-label="${ru ? "Следующая страница" : "Next page"}">→</button>` : `<button id="all" aria-pressed="true">${c.all}</button><button id="saved" aria-pressed="false">${c.favs} <span id="saved-count"></span></button>`}<span id="count" aria-live="polite"></span><button id="reset">${c.reset}</button></div>
 <div id="filters"></div>
 <table><thead><tr>${remote ? "" : `<th>${c.type}</th><th>${c.district}</th><th>${c.area}</th><th><button id="sort">${c.price} <span aria-hidden="true">↕</span></button></th><th aria-label="${c.favs}"></th>`}</tr></thead><tbody></tbody></table>
 <div id="empty" hidden></div></div>
 <details><summary>${c.extra}</summary><div class="examples">${remote ? "" : [c.sort, c.undo, c.stopWord, c.help].map(action).join("")}</div></details>
 ${remote ? `<details><summary>${ru ? "Метаданные и запрос к API" : "Metadata and API request"}</summary><pre id="request"></pre><pre id="metadata"></pre></details>` : ""}
 </section>
 <section class="integration"><div><h2>${c.start}</h2><p>${c.intro}</p><a class="link" href="/docs/">${c.more} ↗</a></div>
 <div class="snippet"><button id="copy">${c.copy}</button><pre><code>${escape(sample)}</code></pre></div></section>
 <section class="agents"><div><h2>${c.agents}</h2><p>${c.agentText}</p></div><a href="/llms.txt">llms.txt ↗</a><a href="/AGENTS.md">AGENTS.md ↗</a></section>
 </main>`;
}
export function html(lang, guide, remote = false) {
  const c = sites[lang],
    otherLang = other(lang),
    path = guide ? "/docs/" : remote ? "/server.html" : "/";
  const title = guide ? c.docs : c.title.replace("<br>", " ");
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
 <title>${title} — Voice Interface</title><meta name="description" content="${c.description}">
 <link rel="canonical" href="${c.host}${path}">
 ${Object.entries(sites)
   .map(
     ([id, site]) =>
       `<link rel="alternate" hreflang="${id}" href="${site.host}${path}">`,
   )
   .join("")}
 <link rel="icon" href="/icon.png"><link rel="stylesheet" href="/style.css">
 ${guide ? "" : `<script type="module" src="/${remote ? "remote" : "main"}.js"></script>`}</head>
 <body><header>${logo}<nav><a href="${guide ? "/" : "/docs/"}">${guide ? c.home : c.docs}</a><a href="${github}">GitHub ↗</a><a lang="${otherLang}" href="${sites[otherLang].host}${path}">${c.other}</a></nav></header>
 ${guide ? `<main class="guide">${guide}</main>` : demo(c, remote)}
 <footer>${logo}<a href="/docs/">${c.docs}</a><a href="/llms.txt">llms.txt</a><a href="${github}/blob/main/LICENSE">MIT</a></footer>
 </body></html>`;
}
