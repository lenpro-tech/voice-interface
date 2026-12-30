# Voice Interface integration guide for coding agents

Use the smallest entry point that fits the app. Inspect its package manager, UI lifecycle, router, table version and existing permissions first. Read [the guide](https://vi.itdevstand.com/docs/) and [the source](https://github.com/lenpro-tech/voice-interface). Use the matching version of the package and guide.

- Install in the app with `npm install voice-interface`. For a local build run `npm ci && npm pack` in the repository and install the archive in the app.
- Import `createVoice` from `voice-interface`. Register explicit callbacks for supported actions. Pass only final transcripts to `await voice.dispatch(text)`. A command with `argument: true` accepts a suffix or a second utterance within `waitMs` (4 seconds by default). Keep ordinary text entry available.
- For local recognition, run `npx voice-interface-assets public/asr`. Serve that directory at `/asr/` on HTTPS or localhost. Import `listen` from `voice-interface/browser`. Start on a user gesture, show listening and error states, stop on unmount or page hide, and call `voice.reset()`. Create one router per mounted scope and avoid duplicate listeners. For SSR, start the microphone only in the client.
- For tables import `createTableCommands` from `voice-interface/table`. Use `vanilla(rows, onChange)`, `tanstack(table)` from `voice-interface/tanstack`, `agGrid(api)` from `voice-interface/ag-grid` or `dataTables(api)` from `voice-interface/datatables`. Check the guide for version requirements. Use actual column IDs, strings for categories and inclusive ranges for numeric values. Compose `createVoice([...filters.commands, ...siteCommands])`.
- For server-side tables use `createRemoteTable` from `voice-interface/remote` (0.2.0+). Pass column metadata, `request(query, signal)` and `onPage`. Register `table.commands`, call `table.refresh()` and dispose with `table.dispose()` on unmount.
- Optional model adapters receive unmatched words and allowed categorical values. Keep hosted credentials server-side. Show proposed filters and require confirmation. Do not send rows, recordings, or secrets. Preserve permission checks for every action and require explicit confirmation for destructive changes.
- Verify typed input, a valid voice trigger, unrelated speech, denied microphone permission, stop and cleanup. Check filtering, undo, reset, and preservation of unrelated filters. Report the browser and recognition source tested.

## In this repository

`src/index.ts` defines the router. `src/browser.js`, `src/worker.js` and `src/asr.js` handle local recognition. `src/table.ts` and `src/filters.ts` implement filtering. `site/main.js` is the bilingual example. Keep the two guides and public API aligned. Run `npm ci`, `npm run assets`, `npm run check` and `npm pack --dry-run`. Do not commit generated files, downloaded models, deployment credentials or real voice samples.
