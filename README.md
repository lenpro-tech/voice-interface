# Voice Interface

[English demo](https://vi.itdevstand.com/) · [Documentation](https://vi.itdevstand.com/docs/) · [Русское демо](https://vi.lenpro.ru/) · [Документация](https://vi.lenpro.ru/docs/) · [Agent guide](AGENTS.md) · [Для агентов](AGENTS.ru.md)

[![CI](https://github.com/lenpro-tech/voice-interface/actions/workflows/ci.yml/badge.svg)](https://github.com/lenpro-tech/voice-interface/actions/workflows/ci.yml)

Headless voice commands for websites. Register phrases and callbacks, then dispatch a final transcript from any recognizer. Use the optional TinyASR browser adapter for local speech recognition or add voice filters to an existing table.

## Install

Install the ESM package with TypeScript declarations from npm. The core has no runtime dependencies.

```sh
npm install voice-interface
```

The same archive is available from [GitHub Releases](https://github.com/lenpro-tech/voice-interface/releases). To build from source, run `npm ci` and `npm pack` in the repository. Install the resulting archive in your app with `npm install ./voice-interface-0.2.0.tgz`.

## Releases

A version tag such as `v0.2.0` on a commit from `main` triggers [the release workflow](.github/workflows/release.yml). It checks the package version, tests and builds the package, publishes to npm with trusted publishing, then attaches the same archive to GitHub Releases.

## Site commands

```ts
import { createVoice } from "voice-interface";

const voice = createVoice([
  {
    phrases: ["открой избранное"],
    run: () => {
      location.assign("/favorites");
    },
  },
  {
    phrases: ["найди", "покажи"],
    argument: true,
    run: (query) => {
      console.log("Search:", query);
    },
  },
]);

await voice.dispatch("Покажи двушки в центре");
```

Exact commands match a complete phrase. Commands with `argument: true` match a prefix followed by a query. The longest matching trigger wins. A standalone trigger waits up to four seconds for a second utterance. Configure `waitMs` and `onPrompt` in the second argument to `createVoice`. Call `voice.reset()` to cancel the wait. Unknown speech returns false. Use only final transcripts. The router normalizes case, punctuation and ё. Register explicit callbacks and keep authorization checks in your application.

## Browser microphone

Run `npx voice-interface-assets public/asr` in your app to fetch the pinned runtime and model files with SHA-256 verification. Serve them at `/asr/` or pass a different base URL. Use HTTPS or localhost and a browser with AudioWorklet. The microphone starts on user action. Stop it when the user leaves the page.

```ts
import { listen } from "voice-interface/browser";

let stop: (() => void) | undefined;
const start = document.querySelector<HTMLButtonElement>("#start")!;
start.onclick = () => {
  stop?.();
  stop = listen(
    (text) => {
      voice.dispatch(text).catch(console.error);
    },
    () => console.log("Listening"),
    (error) => console.error(error),
    { base: "/asr/", language: "ru" },
  );
};
document.querySelector<HTMLButtonElement>("#stop")!.onclick = () => {
  stop?.();
  voice.reset();
};
window.addEventListener("pagehide", () => stop?.());
```

## Table commands

```ts
import { createVoice } from "voice-interface";
import { createTableCommands, vanilla } from "voice-interface/table";

const rows = [{ type: "Двушка" }, { type: "Студия" }];
const target = vanilla(rows, (visible) => console.log(visible));
const filters = createTableCommands(
  target,
  {
    type: {
      label: "Тип",
      values: { Двушка: ["двухкомнатная", "двушку"], Студия: ["студию"] },
    },
  },
  {
    ignore: ["квартира"],
    blocked: ["не", "без", "или"],
    triggers: {
      search: ["покажи", "найди"],
      reset: ["сбрось фильтры"],
      undo: ["отмени"],
      confirm: ["примени"],
      cancel: ["отмена"],
    },
  },
);
const voice = createVoice([
  ...filters.commands,
  {
    phrases: ["помощь"],
    run: () => console.log("Покажи двушку"),
  },
]);
await voice.dispatch("Покажи двухкомнатную квартиру");
```

Search updates the mentioned columns. Reset clears mapped columns. Undo restores the previous filter snapshot once. For text input use `filters.search(query)` directly. The optional model proposes filters for approval via `filters.confirm()` or `filters.cancel()`. Use `onProposal`, `onDismiss` and `onUnresolved` for UI feedback.

Version 0.2.0 runs the adapter tests with AG Grid Community 37.0.0 and DataTables 3.1.8. The table also lists previously tested versions.

| Adapter                      | Tested versions                  | Setup                                                                                                                               |
| ---------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `voice-interface/table`      | Plain objects                    | `vanilla(rows, onChange)` or `filterRows(rows, filters)`                                                                            |
| `voice-interface/tanstack`   | TanStack Table 8.21.3, 9.3.8     | `tanstack(table)` with column filtering and filtered row model. Use `exact` for categories and `inNumberRange` for numeric columns. |
| `voice-interface/ag-grid`    | AG Grid Community 35.3.1, 37.0.0 | `agGrid(api)` with client-side rows, text and number filters, explicit cell types and numeric range bounds.                         |
| `voice-interface/datatables` | DataTables 2.3.8, 3.1.8          | `dataTables(api)` with client-side object rows. Uses a named fixed search alongside existing searches.                              |

For a custom adapter implement `TableTarget` with `read(): Filter[]` and `write(filters: Filter[]): void`. Field IDs correspond to column IDs or row keys. Use strings for categories and inclusive `[min, max]` pairs for numeric ranges.

## Run the bilingual demo

Node 22.12+ or 24, a modern browser and a microphone for voice input.

```sh
npm ci
npm run assets
npm run dev
```

Open http://127.0.0.1:5173. For English use `SITE_LANG=en npm run dev`. Try «Двухкомнатная квартира до 8 млн» or record «Покажи двушку в центре». Click “Включить голос” once, wait for the listening indicator, then say «Покажи двушки в центре», «Отмени», «Сбрось фильтры» or «Стоп». Text search runs after 450 ms of inactivity. Remove individual filters using their chips or reset all filters.

The first activation loads about 35 MiB of local assets. A worker runs TinyASR on 16 kHz audio. The demo stops listening when the tab is hidden. The demo has eight fictional listings.

For ranges, provide a `parse(phrase)` function returning `{match, value: [min, max]}` or undefined. Use TanStack's `inNumberRange` filter. See [the demo mappings](site/schema.js) for Russian price expressions. The demo supports one price bound per query and exact aliases, with case and ё normalization.

Unmatched terms or conflicting values return null. An optional model adapter can propose values for unresolved categorical fields. The original `suggest(phrase, choices)` callback is also supported. Pass only one of these options. The library validates keys and values and marks the result as suggested. The application must decide whether to apply it. The model can misunderstand a phrase even when its output is valid.

## Server-side tables

[Try the demo](https://vi.itdevstand.com/server.html). For local development run `npm run api` in a separate terminal and `npm run dev` for the site. The API requires Python 3.6+ with SQLite. The `voice-interface/remote` adapter requires version 0.2.0 or later of `voice-interface`.

The server supplies `language` and `columns`. Each column needs an `id`, `label` and `type`. Set `searchable` for text search, `values` for enum labels and aliases, and `min`, `max` and `units` for numeric bounds and multipliers. Enable sorting with `sortable`. Use `sortLabel`, `filterLabel` and `aliases` for alternative names. The library generates Russian or English commands and examples in `table.examples`.

```js
import { createVoice } from "voice-interface";
import { createRemoteTable } from "voice-interface/remote";

const api = "/api/voice-table";
const metadata = await fetch(api + "/metadata?lang=en").then((r) => r.json());
const table = createRemoteTable(metadata, {
  pageSize: 6,
  async request(query, signal) {
    const response = await fetch(api + "/search?lang=en", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(query),
      signal,
    });
    if (!response.ok) throw new Error(String(response.status));
    return response.json();
  },
  onPage: ({ rows, total }) => console.log(rows, total),
});
const voice = createVoice(table.commands);
await table.refresh();
await voice.dispatch("Find Park in Central up to 2000 dollars and sort by rent");
```

A combined phrase sends one request. Sorting defaults to ascending. A unit such as “dollars” identifies a numeric column when only one column uses it. Without a unit, the number must fit exactly one column’s range. Name the field when the match is ambiguous.

“Find Park”, “Show in Central” and “Sort by Rent descending” refine the same query. Changing filters or sorting returns to page one. “Reset filters” clears the query. The server validates allowed fields and values, searches, filters and sorts before pagination, then returns `{ rows, total }`. New requests abort older ones. Call `table.dispose()` on unmount.

## Connect your own model

Use any provider, local runtime, or application backend. No provider SDK is required by Voice Interface. For hosted models, keep API credentials on the server.

```ts
import { resolveFilters, type ModelAdapter } from "voice-interface/table";

const model: ModelAdapter = async (request) => {
  const response = await fetch("/api/voice-filters", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  if (!response.ok) throw new Error(`Model endpoint: ${response.status}`);
  return response.json();
};

const proposal = await resolveFilters(transcript, schema, {
  model,
  ignore,
  blocked,
});
```

The endpoint is application-defined. It receives only unmatched words and unresolved categorical fields, for example:

```json
{
  "phrase": "жильё с двумя комнатами",
  "fields": { "type": { "label": "Тип", "values": ["Студия", "Двушка"] } }
}
```

Return a JSON object such as `{"type":"Двушка"}` or `{}` to abstain. Omit unspecified fields. Decode provider-specific envelopes or tool calls inside the adapter. Multiple fields can be returned together. Unknown fields, invalid values and attempts to overwrite recognized filters reject the entire proposal. Transport errors propagate to the caller. The adapter is skipped for complete matches, blocked words, unresolved digits and queries with no available categorical fields. Range parsing remains local.

- `voice-interface/asr` exports `createTinyASR(base, language)`. Serve the assets under `/asr/` by default. Reuse the returned transcriber in a worker and terminate the worker to release model memory.
- `voice-interface/ollama` exports `ollama(field, instructions, model, url)` for one categorical field per call.
- `npm test` builds and runs the core tests. `npm run demo` builds the Vite demo.

## License

MIT for this project. The [TinyASR runtime and models](https://github.com/dkaraush/tinyasr) are separate downloads under Apache 2.0. See the upstream attribution for Silero VAD (MIT) and training data. The optional [Qwen model](https://ollama.com/library/qwen2.5:0.5b) is distributed separately.
