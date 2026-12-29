# Voice Table

Headless voice search for TanStack Table v8. The library turns a transcript into column filters. Your application controls the UI, data, and when to apply changes.

## Run the Russian apartment demo

Node 22.12+ or 24, a modern browser and a microphone for voice input.

```sh
npm ci
npm run assets
npm run dev
```

Open http://127.0.0.1:5173. Try «Двухкомнатная квартира до 8 млн» or record «Покажи двушку в центре». Each search updates the mentioned columns. Remove individual filters using their chips or reset all filters.

The first recording loads about 35 MiB of local assets. A worker runs TinyASR on 16 kHz audio. The mic stops after 15 seconds. The demo has eight fictional listings.

For optional local suggestions, start Ollama, run `ollama pull qwen2.5:0.5b` and enable the checkbox. Try «Квартира с двумя комнатами». The model sees only unmatched words and allowed labels for the apartment type. Verify suggestions before applying them. The default endpoint is http://127.0.0.1:11434/api/generate.

## Integrate

Build with `npm run build`. For a local install use `npm install /path/to/voice-table @tanstack/table-core@8` in your app.

```ts
import { resolveFilters, applyFilters, exact } from 'voice-table'

// Use this column in a table with getFilteredRowModel().
const column = { accessorKey: 'type', filterFn: exact }
const schema = {
  type: {
    label: 'Тип',
    values: { Двушка: ['двухкомнатная', 'две комнаты', 'двушку'] }
  }
}

const result = await resolveFilters('двухкомнатная квартира', schema, {
  ignore: ['квартира'],
  blocked: ['не', 'без', 'или']
})
if (result && !result.suggested) applyFilters(table, result.filters)
```

For ranges, provide a `parse(phrase)` function returning `{match, value: [min, max]}` or undefined. Use TanStack's `inNumberRange` filter. See [the demo mappings](demo/schema.js) for Russian price expressions. The demo supports one price bound per query and exact aliases, with case and ё normalization.

Unmatched terms or conflicting values return null. An optional model adapter can propose values for unresolved categorical fields. The original `suggest(phrase, choices)` callback is also supported. Pass only one of these options. The library validates keys and values and marks the result as suggested. The application must decide whether to apply it. The model can misunderstand a phrase even when its output is valid.

### Connect your own model

Use any provider, local runtime, or application backend. No provider SDK is required by Voice Table. For hosted models, keep API credentials on the server.

```ts
import { resolveFilters, type ModelAdapter } from 'voice-table'

const model: ModelAdapter = async request => {
  const response = await fetch('/api/voice-filters', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request)
  })
  if (!response.ok) throw new Error(`Model endpoint: ${response.status}`)
  return response.json()
}

const proposal = await resolveFilters(transcript, schema, { model, ignore, blocked })
```

The endpoint is application-defined. It receives only unmatched words and unresolved categorical fields, for example:

```json
{"phrase":"жильё с двумя комнатами","fields":{"type":{"label":"Тип","values":["Студия","Двушка"]}}}
```

Return a JSON object such as `{"type":"Двушка"}` or `{}` to abstain. Omit unspecified fields. Decode provider-specific envelopes or tool calls inside the adapter. Multiple fields can be returned together. Unknown fields, invalid values and attempts to overwrite recognized filters reject the entire proposal. Transport errors propagate to the caller. The adapter is skipped for complete matches, blocked words, unresolved digits and queries with no available categorical fields. Range parsing remains local.

- `voice-table/asr` exports `createTinyASR(base, language)`. Serve the assets under `/asr/` by default. Reuse the returned transcriber in a worker and terminate the worker to release model memory.
- `voice-table/ollama` exports `ollama(field, instructions, model, url)` for one categorical field per call.
- `npm test` builds and runs the core tests. `npm run demo` builds the Vite demo.

## License

MIT for this project. The [TinyASR runtime and models](https://github.com/dkaraush/tinyasr) are separate downloads under Apache 2.0. See the upstream attribution for Silero VAD (MIT) and training data. The optional [Qwen model](https://ollama.com/library/qwen2.5:0.5b) is distributed separately.
