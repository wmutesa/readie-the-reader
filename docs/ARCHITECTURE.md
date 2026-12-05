---
title: Readie — Architecture
subtitle: How the reader is built, how data flows, how it is secured, and how it grows to desktop and iPad
---

# Readie — architecture

> **Living document.** Update it when structure, data model, hosting, security or platform plans
> change (see `CLAUDE.md`). PDF copy in `docs/pdf/`.

Last updated: 2026-11-01

**Licence.** Proprietary, all rights reserved (`LICENSE`): use and viewing allowed; copying, forking
for use, redistribution and open-sourcing need a written agreement. Third-party parts keep their own
licences (`THIRD_PARTY_LICENSES.md`).

**Name.** The app is called **Readie** (formerly PRIME Reader; the wordmark is lowercase "readie"). The repository is
`wmutesa/readie-the-reader` (renamed from `prime-reader`; GitHub forwards old links). Every internal name now
says readie too: the packages (`@readie/*`), the schema and migrations (`ReadieSchema`, `READIE_MIGRATIONS`),
the IndexedDB database (`readie-reader`), the preference keys (`readie:*`), the link-fetcher header (`X-Readie`)
and the Workers addresses. The logo's source is `site/icon-r.svg` and the wordmark `site/wordmark.svg` (letter outlines from IM
Fell English, OFL). Site icons are Lucide (ISC), inlined once as an SVG sprite.

## 1. Principles

1. **Local-first.** Documents, notes and marks live on the user's device (IndexedDB). No account, no
   cloud copy, no tracking.
2. **Everything heavy runs on the device.** Rendering (PDF.js), converting (pdf-lib, mammoth),
   exporting (pdf-lib, docx). The server only serves files and fetches web links.
3. **One format inside: PDF.** Every document is turned into a PDF when opened, so every tool works the
   same on every kind of document.
4. **Libraries are wrapped.** Only `@readie/pdf` imports PDF.js; only `@readie/storage` imports Dexie.
5. **Small, tested steps.** Lint, typecheck, unit and browser tests on every push (GitHub Actions).

## 2. The big picture

```
 Browser (the user's device)                                Cloudflare
 ┌───────────────────────────────────────────────┐          ┌──────────────────────────────┐
 │ React app (apps/reader → @readie/tool-reader)   │  files   │ Static assets (apps/reader/  │
 │  ├─ Viewer, toolbar, notes, tour               │◀────────▶│ dist): app, PDF.js, fonts,   │
 │  ├─ @readie/pdf  (PDF.js: render + text)        │          │ dictionary, sample, video    │
 │  ├─ converter (pdf-lib, mammoth) — lazy        │          │ + _headers (CSP, security)   │
 │  ├─ exporters (pdf-lib, docx) — lazy           │  /api/   │                              │
 │  └─ @readie/storage (Dexie → IndexedDB)         │  fetch   │ Worker (worker/index.js)     │
 │       documents · marks · drawings · notes ·   │─────────▶│  /api/fetch → fetch the link │──▶ the web
 │       (never leave the device)                 │          │  stream back, sandboxed      │
 └───────────────────────────────────────────────┘          └──────────────────────────────┘
```

## 3. Repository layout

| Path | What it is |
|---|---|
| `apps/reader` | Thin app shell (Vite + React): mounts `ReaderView`, public files (dictionary, sample, intro video, icons, manifest, `_headers`). |
| `packages/tool-reader` | The reader: viewer, toolbar, menus, notes, tour, converter, exporters. |
| `packages/pdf` | PDF.js wrapper: open, render pages sharply, page text with character offsets, anchors. |
| `packages/storage` | Dexie wrapper: typed collections and the versioned schema (`READIE_MIGRATIONS`). |
| `packages/design` | Shared tokens and small components (Overlay, Segmented…). |
| `packages/core` | Shared types and app context. |
| `worker/` | Cloudflare Worker: `/api/fetch` link fetcher (also used by the Vite dev server). |
| `apps/desktop` | macOS and Windows apps: Tauri 2 shell around `apps/reader/dist` (not an npm workspace). |
| `site/` | Home page (static): copied to the root of `apps/reader/dist` after the build (`scripts/assemble-web.mjs`). The web app is at `/app/`. The home page's manifest (`site.webmanifest`) installs the web app from `/app/`. The old website Worker (`readie-site`) was deleted on 2026-11-08. |
| `e2e/`, `tests/fixtures` | Playwright browser tests and their documents. |
| `docs/` | These documents (Markdown) and their PDFs (`docs/pdf`, built by `npm run docs:pdf`). `docs/wiki/` holds the GitHub wiki pages. |
| `.github/` | CI (`workflows/ci.yml`), wiki publishing (`workflows/wiki.yml`), Dependabot, issue and pull request templates, `CODEOWNERS`. |

## 4. Data flow

**Opening a document.** File or link → `convert.ts` (lazy-loaded) detects the type by name and first
bytes → PDF is kept as is; Word goes through mammoth to HTML; HTML/Markdown/text become blocks →
the typesetter lays them out with pdf-lib (standard fonts + Symbol, so the text layer's
metric-compatible fonts keep selection exact) → the PDF bytes are stored in `readerFiles` → PDF.js
opens it. **Progressive opening:** the first 6 pages are read and the document is shown at once; the
rest are read in the background in parallel batches of 48, filling in as they come. Pages not read
yet are stand-ins of the right size (so the scrollbar, page box and jumps work at once).

**Drawing pages.** Each page is shown at a whole number of CSS pixels (even width, so a centred page
never sits on a half pixel) and drawn at exactly one canvas pixel per screen pixel, off screen first and
then swapped in (no blur, no blank flash on zoom). The drawing is cut into horizontal **strips** of at
most 4 million device pixels; each strip draws itself only when near the window and frees its memory
when far. So any zoom is drawn at full density without hitting the browser's canvas limit.

**Older browsers.** `@readie/pdf` loads PDF.js's *legacy* build (it adds features older Safari lacks,
such as iterator helpers and base64 methods) and, before that, `streamPolyfill.ts`: older Safari cannot
loop over a ReadableStream with `for await`, which PDF.js uses to read every page's text.

**PDF.js data.** Fonts for PDFs that do not embed them (like the documents Readie converts), character
maps for Chinese, Japanese and Korean text, a colour profile and the JPEG 2000 / JBIG2 image decoders
are copied from `pdfjs-dist` into `public/pdfjs/` at build time and loaded only when a document needs
them. PDF.js never runs scripts embedded in PDFs (its script engine is not shipped).

**Text boxes.** Each piece of invisible text runs from the top of capitals to the bottom of descenders
(the baseline sits at 0.82 of the font size, `TEXT_ASCENT`), so highlights and the selection are centred
on the printed letters; underline and strike-through are placed from the same baseline.

**Staying light.** Only pages within ~1,200 px of the window build their text layer and marks
(nearness is measured against the scrolling page area); page callbacks are stable, so a page redraws
only when its own data changes; the current page is found by a binary search over page positions.

**Marking up.** The selection is mapped to character offsets in the page text. A mark stores its page,
offsets **and** the quoted text with a little text before and after (an *anchor*), so it is found again
even if offsets drift. Pen and marker strokes are stored in PDF points; the highlighter dragged over empty
paper stores a marker stroke. Highlight boxes on one line are merged into one band, so there are no seams.
Clicking a mark does nothing; only the eraser removes marks.

**Notes folder (desktop app).** `packages/tool-reader/src/notesFolder.ts` gathers every document’s notes,
summaries and marks, builds one combined document per chosen format (`combinedNotesPdf` /
`combinedNotesDocx`, the same writers as the single-document downloads) and writes it with
`@readie/desktop`. Writes are debounced (`SAVE_DELAY_MS`, 2 s) and never overlap. Writing happens only in the desktop
app: the Tauri permissions allow the folder picker and writing a file (`fs:allow-write-file`); the folder the
user picks is the only place written. Browsers never see this feature. Journal content is not involved.

**Notes editor.** A `contenteditable` page using the browser's rich-text commands, kept flat (one block
per line: paragraphs, headings, lists, boxes, dividers). Pasted text comes in plain. Downloads read the
HTML with `DOMParser` into the same blocks the PDF and Word writers use.

**Exporting.** pdf-lib draws marks into a copy of the PDF (highlights with *multiply*, or *screen* on
inverted pages in dark mode) and appends the notes; notes alone go to PDF (pdf-lib) or Word (docx).

## 5. Data model (IndexedDB database `readie-reader`)

| Store (since) | Key | Holds |
|---|---|---|
| `readerFiles` (v2) | id | PDF bytes, name, page count, last page, source type/URL |
| `highlights` (v2) | id | fileId, page, color, tone, style (highlight/underline/strike), offsets + anchor |
| `readerNotes` (v3) | id | Older card notes (moved into `notebooks` on first open) |
| `summaries` (v3) | `fileId:scope:from-to` | Summaries from earlier versions (kept and still exported; no longer editable) |
| `drawings` (v4) | id | Pen/marker strokes (points in PDF units) |
| `notebooks` (v5) | fileId | The notes page: simple HTML from the notes editor (p, h3, ul/ol, blockquote, hr, b/i); plain text from older versions is read too and turned into paragraphs when edited |
| `markImports` (v6) | fileId | Completion marker for markup imported from a PDF |
| `fileInfo` (v7) | id | PDF-free metadata used for library lists. The upgrade populates it from `readerFiles`. |

Append migrations to `READIE_MIGRATIONS`. A transaction keeps document changes and dependent records
consistent. Backups are versioned JSON files containing the seven library data stores and base64 PDF
bytes. Restore validates the snapshot before writing and recreates the metadata index atomically.
Browser preferences and desktop folder settings are stored separately from the library.

## 6. Security

- **No third parties.** The page only talks to its own site (`connect-src 'self'`); fonts, dictionary
  and libraries are self-hosted.
- **Headers** (`apps/reader/public/_headers`): strict Content-Security-Policy (no inline scripts, no
  eval; `wasm-unsafe-eval` for PDF.js image decoders), `frame-ancestors 'none'`, `nosniff`,
  `no-referrer`, a locked-down Permissions-Policy, HSTS.
- **Link fetcher** (`worker/proxy.js`): GET only; requires the `X-Readie: 1` header (other sites
  cannot send it without permission); http/https only; refuses private/local addresses and links over
  4,096 characters; 25 s connect timeout; 50 MB cap while streaming; responses carry
  `Content-Security-Policy: sandbox`, so fetched pages can never run as part of this site; optional
  per-visitor rate limit (`LINK_LIMITER` binding). Host string checks alone cannot verify the address selected by DNS. The launch checklist tracks
  production egress and rate-limit verification.
- **Untrusted documents** are parsed in the browser: HTML via `DOMParser` (scripts never run; only text,
  structure and image addresses are read); PDFs by PDF.js 6, which never uses eval.
- **Supply chain:** exact dependency versions, lockfile, Dependabot weekly, `npm audit` in CI for
  shipped dependencies.

To switch on the rate limit, add to `wrangler.jsonc`:

```jsonc
"ratelimits": [{ "name": "LINK_LIMITER", "namespace_id": "1001", "simple": { "limit": 30, "period": 60 } }]
```

## 7. Build, test and deploy

| Step | Command |
|---|---|
| Develop | `npm run dev` (reader, 5175) · `npm run dev:site` (website, 5179) |
| Check | `npm run lint` · `npm run typecheck` · `npm test` · `npm run e2e` |
| Build | `npm run build` (also builds the dictionary from WordNet) |
| Release check | `npm run release:check`: only production files in `apps/reader/dist` and `site/`, no source maps or dev-server code, within Cloudflare's limits (CI runs it) |
| Docs | `npm run docs:pdf` (Markdown → PDF in `docs/pdf`) |
| Deploy reader | push to `main` → Cloudflare Workers Builds (`wrangler.jsonc`) |
| Deploy website | push to `main` → the `readie` Worker serves the home page and `/app/` (the separate `readie-site` Worker was deleted on 2026-11-08) |
| WebKit | `.github/workflows/webkit.yml` (by hand, weekly): the browser tests in WebKit on a Mac |
| CI | `.github/workflows/ci.yml`: lint, typecheck, unit, build, release check, browser tests, audit, docs PDFs as an artifact |
| Desktop apps | tag `desktop-vX.Y.Z` → `.github/workflows/desktop.yml` builds macOS (universal .dmg) and Windows (.exe, .msi) on GitHub and publishes a release with stable file names |

**Production vs development.**

| Ships to users | Development only (never deployed) |
|---|---|
| `apps/reader/dist` + `worker/` (the reader, from `main`) | `tests/`, `e2e/`, `docs/`, `scripts/`, `.github/` |
| `site/` (the home page, from `main`, built into the reader) | Source maps (not built) |
| Desktop installers (from `desktop-v*` tags) | The dev server's `/__fixtures` and local link fetching (`vite.config.ts`, `apply: "serve"`) |
|  | Fixture generators (`tests/fixtures/make-*.py`) |

## 8. Scalability

- **Users:** the server holds no user data and does almost no work per user; static files are served from
  Cloudflare's edge worldwide. Cost grows only with link openings (Worker requests).
- **Documents:** pages render only near the viewport; previews render lazily; long documents read text
  in parallel batches. Next: progressive opening, and a Web Worker for search on very long documents.
- **Code:** packages with one-way dependencies; heavy libraries split into lazy chunks; strict
  TypeScript; ESLint rules (React hooks, no cross-package reach-ins).
- **Data model:** versioned migrations; every record keyed by document, ready for sync (each row has an
  id and update time).

## 9. Desktop and iPad apps

**Tauri 2**, from the same code. **macOS and Windows are built** (`apps/desktop`, see its README);
iPadOS is next.

How the desktop apps work:
- `apps/desktop/src-tauri` is a small Rust shell that opens one window showing the reader built into
  the app (`apps/reader/dist`, served from the app's own origin). It is not an npm workspace, so the
  web build never needs Rust.
- **Title bar:** in the desktop app the reader's toolbar is the window's title bar (as in Word). On a Mac the
  window uses an overlay title bar and the traffic-light buttons float over the toolbar; on Windows there is
  no system frame and the toolbar draws minimize, maximize and close (`core:window` permissions in
  `capabilities/default.json`). The web app is unchanged (`isDesktop()` decides, `packages/desktop`).
- **Web links:** the reader is built with `VITE_LINK_FETCHER` set to the reader's address, so links go
  through the same Worker. The Worker allows cross-origin requests only from the Tauri origins
  (`tauri://localhost`, `http(s)://tauri.localhost`).
- **Security:** the app's CSP mirrors the web one, plus `connect-src` for the link fetcher. Tauri must
  not add hashes to `style-src` (`dangerousDisableAssetCspModification: ["style-src"]`): a hash makes
  browsers ignore `'unsafe-inline'`, and the reader positions pages and marks with inline styles.
- **Files:** opened with the page's own file picker or by dropping them on the window (Tauri's own drop
  handler is turned off so the page receives the file).
- **Downloads** go to the Downloads folder. **Storage:** IndexedDB in the app's own data folder (a
  separate library from the browser).
- **Signing:** not yet; installers show a first-run warning until Apple notarisation and a Windows
  code-signing certificate are added (repository secrets).

| | Tauri 2 (recommended) | Electron | Capacitor |
|---|---|---|---|
| Platforms | macOS, Windows, Linux, iOS/iPadOS, Android | Desktop only | iOS/iPadOS, Android (+ desktop via Electron) |
| App size | ~5–15 MB (system web view) | ~100 MB+ | ~10–20 MB |
| Web code reuse | Full | Full | Full |

What changes in the native apps:
- **Later:** native HTTP (Tauri plugin) could fetch pages directly, without the Worker.
- **Files:** native open/save dialogs and drag-and-drop; optional "keep my library in a folder".
- **Storage:** IndexedDB inside the app's own container keeps working and is not subject to Safari's
  7-day rule; later, SQLite or files for very large libraries.
- **Offline:** the whole app ships inside the package.
- **iPad:** Apple Pencil already draws (pointer events with pressure); add palm rejection, Scribble-safe
  inputs, Split View and larger touch targets.
- **Distribution:** Apple Developer Program ($99/year) for the Mac App Store, notarisation and the iPad
  App Store; a code-signing certificate for Windows; Tauri's updater for desktop updates.
- Until the iPad app, the **installable web app** (Add to Home Screen) is the iPad option.

## 10. Accounts and sync (later)

Optional accounts (passkeys/email), sync of notes and marks with end-to-end encryption,
stored in Cloudflare D1/R2 with Durable Objects for live updates. PDFs stay on the device unless the
user opts in to syncing files.
