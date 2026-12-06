<div align="center">

# Readie

**Read closely. Keep your own notes.**

[![CI](https://github.com/wmutesa/readie-the-reader/actions/workflows/ci.yml/badge.svg)](https://github.com/wmutesa/readie-the-reader/actions/workflows/ci.yml)
[![License: Proprietary](https://img.shields.io/badge/license-proprietary-141414.svg)](LICENSE)

[Open the reader](https://readie.engineering-willy-mutesa.workers.dev/app/) ·
[Website](https://readie.engineering-willy-mutesa.workers.dev/) ·
[Wiki](https://github.com/wmutesa/readie-the-reader/wiki) ·
[Privacy and terms](https://readie.engineering-willy-mutesa.workers.dev/#privacy) ·
[Support](SUPPORT.md)

</div>

Readie is a private reader for PDFs, Word files and web pages. Read the original layout, select text
exactly, mark it up, write notes as you read, and export to **PDF, Word or Google Docs**.

Readie processes imported files and notes on your device and works without an account.

Your library is stored in this browser or desktop app. Use **More (⋯) → Download library backup**
to save a ZIP with your documents, reading positions, notes and marks. On the start screen of an empty
library, choose **Restore library backup** and select the ZIP. Store backups somewhere private because they contain your
documents and notes. Clearing site data or switching browser profiles can make your library unavailable.

If browser storage is unavailable, Readie opens a temporary library for the
current tab. Download a ZIP backup before reloading or closing the tab.

## Features

- **Open** PDF, Word (.docx), HTML, Markdown, text, or any web link.
- **Mark up**: highlight, underline, strike through, pen, marker and an eraser. Marks sit under the text.
- **Notes** as one page beside the document, with a short guide to taking good notes. **Note** quotes a
  passage with its page number.
- **Find**, **define** (built-in dictionary) and **zoom**, sharp at any zoom level.
- **Export** notes or the marked-up document as PDF, Word, or a file for Google Docs.
- **Light, dark or system** appearance. Pure black and white.

## Editing notes

The notes toolbar has undo, redo, emphasis, highlight colors, a highlight
eraser, lists, and indentation. Select text in the notes to format it.
Paste can keep supported formatting such as bold, underlines, and lists.
Use **Tab** and **Shift+Tab** to adjust indentation. Press **Escape**,
then **Tab**, to move focus out of the editor.

## Offline library and source notes

- Choose **More (⋯) → Download library backup** for PDFs that open in Preview,
  notes as PDF and plain text, and an exact library snapshot. For a PDF with its
  marks drawn in, use the open document’s **Download** menu.
- Select or drop multiple files at once. Readie keeps repeated imports as
  separate copies.
- Paste a Canva design or Google Slides presentation link to save a source
  page for notes. Open the original from **Document info** in the web app to
  use the slides, embedded links and media.
- On the web, choose **Open link → Annotate from another tab** to set up a
  Readie bookmark. Use it on an online document to open or resume a copy in
  Readie. On phones, you can paste the link into **Open link**, then return to
  that copy from **Documents**.

## Download

| Platform | How |
|---|---|
| Browser | [Open the reader](https://readie.engineering-willy-mutesa.workers.dev/app/). Nothing to install. |
| Add to Home Screen or Dock | Use the install steps on the [website](https://readie.engineering-willy-mutesa.workers.dev/). |
| Desktop apps (macOS, Windows) | Coming soon. |

Public desktop distribution is pending signing and installer verification.

## Run from source

Requires Node 24 (see `.nvmrc`).

```bash
npm ci
npm run dev          # the reader at http://localhost:5175/app/
npm run dev:site     # the website at http://localhost:5179
```

Useful commands:

```bash
npm run check        # lint, typecheck and unit tests
npx playwright install chromium
npm run e2e          # Chromium browser tests
npm run build        # production build
npm run release:check
```

## Project layout

| Path | What it is |
|---|---|
| `apps/reader` | The reader web app (Vite + React) |
| `apps/desktop` | The macOS and Windows apps (Tauri 2) |
| `packages/tool-reader` | The reader itself: pages, selection, notes, exports |
| `packages/pdf`, `packages/storage` | PDF.js wrapper and the IndexedDB schema |
| `site/` | The public website |
| `worker/` | Cloudflare Worker: static files and the link fetcher |
| `docs/` | Development guide, limits, architecture, wiki source (PDF copies in `docs/pdf/`) |

## Documentation

- [Development guide](docs/DEVELOPMENT.md) · [Limits and performance](docs/LIMITS.md) ·
  [Architecture](docs/ARCHITECTURE.md)
- [Contributing](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Support](SUPPORT.md) ·
  [Security policy](SECURITY.md) · [Changelog](CHANGELOG.md)

## Privacy

Documents, notes and marks stay in your browser or desktop app. **Open link** sends the URL to
Readie’s Cloudflare Worker so it can fetch the linked page or file. See the
[privacy notice](https://readie.engineering-willy-mutesa.workers.dev/#privacy).

## License

Readie is proprietary software, © 2026 Willy Mutesa. All rights reserved. See [LICENSE](LICENSE) for the
terms. Open-source components keep their own licenses, listed in
[THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
