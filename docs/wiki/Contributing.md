# Contributing

The full guide is [`CONTRIBUTING.md`](https://github.com/wmutesa/readie-the-reader/blob/main/CONTRIBUTING.md).
In short:

1. Node 24, `npm install`, `npm run dev` (reader) / `npm run dev:site` (website).
2. Small, focused pull requests from a branch or fork; fill in the template.
3. `npm run check` before you push; `npm run e2e` for anything visible.
4. Update `docs/` (and `npm run docs:pdf`), `CHANGELOG.md`, and these wiki pages when behaviour changes.
5. Keep it local-first: documents, notes and marks never leave the device.
6. Readie is proprietary: contributions are licensed to the owner (see [[License]]).

## How the code is laid out
| Path | What it is |
|---|---|
| `apps/reader` | The reader app shell |
| `packages/tool-reader` | The reader itself: viewer, tools, notes, exports |
| `packages/pdf` | PDF.js wrapper |
| `packages/storage` | IndexedDB (Dexie) wrapper and the versioned schema |
| `worker/` | Cloudflare Worker: static files and the web-link fetcher |
| `site/` | The public website |
| `apps/desktop` | The macOS and Windows apps (Tauri 2) |
| `docs/` | Living docs (development tracker, limits, architecture) and these wiki pages |

Deeper detail: [`docs/ARCHITECTURE.md`](https://github.com/wmutesa/readie-the-reader/blob/main/docs/ARCHITECTURE.md).

## Good first issues
Look for the `good first issue` and `help wanted` labels.
