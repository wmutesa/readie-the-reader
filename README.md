# PRIME Reader

A private reader for PDFs: read the original layout, select text exactly, highlight it in four
colors, and keep the highlights in a sidebar. Everything is saved on your own device.

Part of the WRIDER academic workspace. This repository holds the standalone Reader only.

## Run it

```bash
npm install
npm run dev        # opens http://localhost:5175
```

Click **Import PDF**, pick a PDF (or `tests/fixtures/sample.pdf`), and drag across text.

## Where data is saved

In your browser's IndexedDB, under the site `http://localhost:5175`, in the database `wrider-reader`.
Nothing is sent to a server. Clearing the site's data in the browser deletes the PDFs and highlights.

## Test

```bash
npm test           # unit tests
npm run typecheck
npm run lint
npm run build
npm run e2e        # browser tests (Playwright)
```

## Layout

- `apps/reader`: the standalone Reader app (Vite + React).
- `packages/tool-reader`: the Reader UI and selection logic.
- `packages/pdf`: the only code that talks to PDF.js.
- `packages/storage`: the IndexedDB schema.
- `packages/core`, `packages/design`: shared app context and design tokens.

## Licenses

PDF.js (Apache-2.0) and other notices are in `THIRD_PARTY_LICENSES.md`.
