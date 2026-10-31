# PRIME Reader

A private reader for PDFs. Read the original layout, select text exactly, highlight it in four
colors, and keep every highlight in a sidebar. Everything stays on your own device.

## Features

- Import a PDF; pages keep their original layout, with continuous scrolling and zoom.
- Select text with the mouse, across lines and across pages. Selections are exact, character by character.
- Four highlight colors. Highlights survive zoom and reload, and are re-found if the text moves.
- Sidebar: highlights for this page or all pages, filter by color, show on page, copy, remove.
- Page jump box; the sidebar collapses to give the pages more room.

## Run it

```bash
npm install
npm run dev        # opens http://localhost:5175
```

Click **Import PDF** and pick a PDF, or use `tests/fixtures/sample.pdf` from this repo.

## Where data is saved

In your browser's IndexedDB, under the site `http://localhost:5175`, in the database `prime-reader`
(tables `readerFiles` and `highlights`). Nothing is sent to a server. Clearing the site's data in the
browser deletes your PDFs and highlights. Other browsers and profiles do not see them.

## Test and build

```bash
npm test           # unit tests
npm run typecheck
npm run lint
npm run build
npm run e2e        # browser tests (Playwright)
```

## Layout

- `apps/reader`: the app shell (Vite + React).
- `packages/tool-reader`: the reader UI and selection logic.
- `packages/pdf`: the only code that talks to PDF.js.
- `packages/storage`: the IndexedDB schema and migrations.
- `packages/core`: app context.
- `packages/design`: base styles and fonts.

## Licenses

See `THIRD_PARTY_LICENSES.md`.
