<div align="center">

# Readie

**Read closely. Keep your own notes.**

[![CI](https://github.com/wmutesa/readie-reader/actions/workflows/ci.yml/badge.svg)](https://github.com/wmutesa/readie-reader/actions/workflows/ci.yml)
[![License: Proprietary](https://img.shields.io/badge/license-proprietary-141414.svg)](LICENSE)

[Open the reader](https://prime-reader.engineering-willy-mutesa.workers.dev/) ·
[Website](https://prime-reader-site.engineering-willy-mutesa.workers.dev/) ·
[Desktop downloads](https://github.com/wmutesa/readie-reader/releases/latest) ·
[Wiki](https://github.com/wmutesa/readie-reader/wiki)

</div>

Readie is a private reader for PDFs, Word files and web pages. Read the original layout, select text
exactly, mark it up, write notes as you read, and export to **PDF, Word or Google Docs**.

Your documents and notes stay on your device. There is no account, no cloud copy and no tracking.

## Features

- **Open** PDF, Word (.docx), HTML, Markdown, text, or any web link.
- **Mark up**: highlight, underline, strike through, pen, marker and an eraser. Marks sit under the text.
- **Notes** as one page beside the document, with a short guide to taking good notes. **Note** quotes a
  passage with its page number.
- **Find**, **define** (built-in dictionary) and **zoom**, sharp at any zoom level.
- **Export** notes or the marked-up document as PDF, Word, or a file for Google Docs.
- **Light, dark or system** appearance. Pure black and white.

## Download

| Platform | How |
|---|---|
| Browser | [Open the reader](https://prime-reader.engineering-willy-mutesa.workers.dev/). Nothing to install. |
| Add to Home Screen or Dock | Use the install steps on the [website](https://prime-reader.engineering-willy-mutesa.workers.dev/). |
| macOS (11+) | [Latest release](https://github.com/wmutesa/readie-reader/releases/latest): `Readie-macOS.dmg` |
| Windows (10+) | [Latest release](https://github.com/wmutesa/readie-reader/releases/latest): `Readie-Windows-setup.exe` or `.msi` |

The desktop apps are not notarized yet. On a Mac, open Readie once, then choose **System Settings →
Privacy & Security → Open Anyway**. On Windows, choose **More info → Run anyway**.

## Run from source

Requires Node 24 (see `.nvmrc`).

```bash
npm install
npm run dev          # the reader at http://localhost:5175
npm run dev:site     # the website at http://localhost:5179
```

Useful commands:

```bash
npm run check        # lint, typecheck and unit tests
npm run e2e          # browser tests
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
| `docs/` | Development tracker, limits, architecture, wiki source (PDF copies in `docs/pdf/`) |

## Documentation

- [Development tracker](docs/DEVELOPMENT.md) · [Limits and performance](docs/LIMITS.md) ·
  [Architecture](docs/ARCHITECTURE.md)
- [Contributing](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Support](SUPPORT.md) ·
  [Security policy](SECURITY.md) · [Changelog](CHANGELOG.md)

## Privacy

Documents, notes and marks are stored in your browser (or in the desktop app's own data folder). They are
never uploaded. The only server code is the link fetcher, which fetches a web link on your behalf and
keeps nothing.

## License

Readie is proprietary software, © 2026 Willy Mutesa. All rights reserved. See [LICENSE](LICENSE) for the
terms. Open-source components keep their own licenses, listed in
[THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
