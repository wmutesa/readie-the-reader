# Readie

[![CI](https://github.com/wmutesa/readie-reader/actions/workflows/ci.yml/badge.svg)](https://github.com/wmutesa/readie-reader/actions/workflows/ci.yml)

A private, local-first reader for PDFs, Word files and web pages. Read the original layout, select text
exactly, mark it up, write notes as you read, and take everything with you as **PDF, Word or Google
Docs**. Documents and notes stay on your own device: no account, no cloud copy, no tracking.

**Live:** https://prime-reader.engineering-willy-mutesa.workers.dev · **Status:** private alpha → public beta

| Document | What it covers |
|---|---|
| [Development tracker](docs/DEVELOPMENT.md) ([PDF](docs/pdf/DEVELOPMENT.pdf)) | What is done, blockers before public testing, roadmap, update log |
| [Limits and performance](docs/LIMITS.md) ([PDF](docs/pdf/LIMITS.pdf)) | Measured speeds and sizes, format limits, storage, browsers, whether Cloudflare is enough |
| [Architecture](docs/ARCHITECTURE.md) ([PDF](docs/pdf/ARCHITECTURE.pdf)) | Packages, data flow, data model, security, scalability, desktop and iPad plan |
| [Security policy](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) | Reporting problems, how to work on it, what changed |

## What it does

- **Open more than PDFs.** Word (.docx), web pages and HTML files, text and Markdown — or paste a **web
  link**. Each is typeset into a clean PDF page when you open it, keeping headings, **bold**, *italic*, links,
  nested lists, quotes, code, tables and pictures (from Word files and web pages), with page numbers, so every
  tool below works on it. Standard fonts are used, plus Symbol for Greek letters and math signs, so selection
  stays exact. Picture files on their own (PNG, JPG) are not opened. Links are fetched by this site's own small server
  (`worker/proxy.js`, at `/api/fetch`), because browsers do not let one site read another; your browser only
  ever talks to this site. **Any kind of document link** works: a page, a PDF, a Word file or plain text (the
  reader looks at the first bytes to tell what it is). Slow sites are fine: the server waits up to 25 seconds
  for a site to start answering, then streams the download through. If a link fails you get a short reason.
- **Download** (toolbar) in the app's main formats — **PDF, Word and Google Docs**:
  - **Notes as PDF**, **Notes as Word (.docx)**, and **Notes for Google Docs** (a .docx: upload it to Google
    Drive and open it with Google Docs). Each holds your notes and marked passages.
  - The **document as PDF with your marks** (highlights, lines, pen and marker drawn in; notes at the end), or
    **as imported**.
- **Sharp pages at any zoom.** Pages are drawn at exactly one canvas pixel per screen pixel (whole-pixel page
  sizes, drawn off screen and swapped in, so nothing blurs or flashes); zoomed far in, a page is drawn in
  strips that each stay under the browser's canvas limit, so 300 % on a Retina screen is as sharp as 100 %
  (twice as sharp on a Retina
  Mac) and redrawn when you zoom.
- **Exact selection.** Drag across words, lines or pages; double-click a word. The selection lands on the
  letters you see (see "How accurate is the selection?").
- **Markup tools** (top bar, or keys V H U S P M E; Esc goes back to Select):
  - **Select** text, then choose from the bar: eight colors, underline, strike-through, note, define, copy.
  - **Highlight**, **Underline**, **Strike through**: drag over text and it is marked at once. Each has its
    own upward-pointing cursor. The highlighter also draws freely, like a marker, where you drag over empty
    paper (pictures, formulas, margins); highlights on several lines join into one soft band per line.
  - **Pen** (thin ink on top of the page) and **Marker** (broad stroke under the ink).
  - **Eraser**: rubs out where it passes, like a real one. It cuts pen and marker strokes at that spot and
    removes highlights and lines it touches; three sizes. **Clear this page** and **Clear all pages** clean
    everything at once (they ask twice). Notes are never erased.
  - **Colors**: eight colors in a light and a strong version, plus black for underline, strike-through and the
    pen. Highlights and marker strokes sit under the ink, so text stays black; underline and strike-through
    lines are placed from the PDF's own baseline.
  - Clicking a mark never changes or removes it: only the **eraser** removes marks.
- **How to take good notes.** The first time, the notes panel shows a short guide (use your own words, less
  but better, questions are notes, summarise as you go, connect it, review soon) and a ready-made format
  (source, main claim, evidence, key terms, questions, summary, connections) you can drop in with one click.
  The **?** button in Notes opens it again.
- **Notes are one free page**, like a light document editor on white paper: bold, italic, headings, bullets,
  numbering, boxes and dividers (from the small toolbar, or type `- `, `1. `, `> `, `# ` at the start of a
  line; Tab indents a bullet). Select
  text and press **Note** to quote it where you are writing — `“the passage” (p. 3)` — and keep typing below
  it. It saves as you type (no Save button). Notes from earlier versions were moved into this page.
- **Notes sidebar or pop-out.** Dock the notes at the side (drag its left edge to make it wider or narrower), or pop them out into a floating panel you can drag
  anywhere (or move with the arrow keys on its grip) and resize. Your choice and position are remembered.
- **Two pages** side by side as separate sheets with a gap (1  2, 3  4 …): the two-page button next to zoom.
- **Folder icon**: your list of documents, each with an icon for its kind, page count and date. Click one to
  open it; the round buttons on each row **download** its PDF or **delete** it (click twice). The round
  search button next to "Documents" expands into a box that filters the list. The document's name shows in the
  browser tab.
- **⋯ menu** (top right): **Open file…** (or drag one onto the window), **Open link…**, **Document info**
  (title, author, pages, page size, file size, dates, PDF version), **Remove this document**, and
  **Appearance** (Light, Dark, or Same as system).
- **Define** shows dictionary definitions from WordNet, served by this site itself (no outside service), and
  finds regular forms ("jumps" → "jump"). On a Mac you can also Force Click a word, or right-click it and
  choose **Look Up**, for Apple's Dictionary. A web page cannot open Apple's or Windows' dictionaries itself.
- **Zoom.** Trackpad pinch (or Ctrl + scroll) zooms around the pointer; ⌘+ / ⌘− / ⌘0 (Ctrl on Windows);
  − and + in the top bar; the percentage opens a menu with Fit width (the default, up to a comfortable 160%),
  exact sizes, and single or two pages.
- **Top bar by priority**: the markup tools and color in the middle; search, notes, download and
  zoom on the right; pages and documents on the left. **It folds up as the window narrows**: the tool buttons
  become one tool menu, then the search box becomes a button (⌘F still works), the page-layout and zoom
  steps hide (the zoom % menu keeps them), and Download moves into the ⋯ menu.
- **Search** the document: case-insensitive, finds phrases across line breaks, steps with Enter / Shift+Enter.
- **Pages rail** with a dot on pages that have marks; page box ("1 of 12"); reopens where you stopped.
- **Intro video and guided tour for new users.** The first time the reader opens, a short intro video
  (`apps/reader/public/intro/intro.mp4`, recorded from the app itself, with a calm original music bed;
  it starts muted, and a "Sound on" button turns the music on) plays on a welcome card.
  Then a short tour points at each part (tools,
  colors, selection, notes, search, download, documents, ⋯ menu) and can open a **sample paper**
  to try everything on. Replay both from **⋯ → Intro and tour**; the empty screen also offers the sample and the intro.
- **One palette.** Nine hues (yellow, orange, red, pink, purple, blue, teal, green, gray) in a light and a
  strong tone, plus white and black — every color works with every tool. In dark mode the swatches show
  the color you will actually see.
- **Big documents open at once.** The first pages show straight away; the rest are read in the background
  (a 3,000-page PDF is fully read in about 11 s while you already read and scroll). Only pages near the
  window build their text layer and marks, so long documents stay smooth.
- **Ink follows the mode.** Underline, strike-through and the pen use black on white pages and white in
  dark mode (the color card shows it as white there).
- **Downloads follow the mode.** In dark mode, "Document as PDF, with my marks", "Notes as PDF" and the Word
  files come out dark (black pages, white text, white ink, highlights in their dark-mode tones); in light
  mode they are white. Switch modes and the next download follows.
- **Light mode by default** (choose Dark or Same as system in the ⋯ menu). Clickable things show a pointer,
  buttons press with a little spring, the chosen tool sits on a pill that slides between tools, new
  highlights sweep in, and menus slide open — all of it switched off for people who ask for less motion.
- **When something can't be opened**, a card explains why, lists what Readie opens and what to do
  next, with buttons to open a file or try a link.
- **Pure black and white.** Light mode is white with black text. Dark mode is black with white text — and the
  document itself turns black with white text (its colors keep their hue).

## Website (info and download page)

The website is a separate site from the reader, in `site/` (plain HTML, CSS and screenshots, no build).
It explains the reader, links to the web app, shows how to install it, lists the
planned Mac, Windows and iPad apps, and has a FAQ and a GitHub link. The screenshots (`reader-*.webp`)
were made from the real app working on the sample paper.

- **Preview it:** `npm run dev:site` → http://localhost:5179
- **Reader address:** set once on `<body data-reader="…">` in `site/index.html`; every "Open the reader"
  link uses it.
- **GitHub link:** off while the repository is private. When it goes public, change `data-public="false"`
  to `data-public="true"` on the `#source` section; the button then links to the repository.
- **Put it online:** it is its own Cloudflare Worker, `prime-reader-site` (settings in `wrangler.site.jsonc`).
  See "Put the website online" below.

**Installing the reader:** the reader web app installs like an app with its own icon and window.
- Safari on a Mac: File → Add to Dock.
- Chrome or Edge: the install icon in the address bar.
- iPad or iPhone: Share → Add to Home Screen.

This uses `apps/reader/public/manifest.webmanifest` and the icons next to it.

## Run it

```bash
npm install
npm run dev        # opens http://localhost:5175
```

Click **Import PDF** and pick a PDF, or use `tests/fixtures/sample.pdf` from this repo.

## Put it online (so updates need no download)

The app is a static site, so any static host can serve it. With Netlify (free, works with a private repo):

1. Sign up at https://app.netlify.com with your GitHub account.
2. **Add new site → Import an existing project → GitHub →** pick `prime-reader`.
3. The settings are read from `netlify.toml` (build `npm run build -w apps/reader`, publish `apps/reader/dist`, Node 24). Click **Deploy**.
4. From then on, every push to `main` publishes the new version in about a minute. Open your site's link and reload.

With Cloudflare Pages instead (also free, also works with a private repo):

1. Sign up at https://dash.cloudflare.com, then **Workers & Pages → Create → Pages → Connect to Git**.
2. Let it access GitHub and pick `prime-reader`, branch `main`.
3. Build settings (Cloudflare does not read `netlify.toml`):
   - Framework preset: **None**
   - Build command: `npm run build -w apps/reader`
   - Build output directory: `apps/reader/dist`
   - Root directory: leave empty
   - Environment variable (only if the build complains about the Node version): `NODE_VERSION` = `24`. The repo's `.node-version` file already asks for Node 24.
4. **Save and Deploy.** Your site is `something.pages.dev`; every push to `main` publishes again.

Your PDFs and notes stay in your browser for that site's address, so they are separate from the ones you saved at `localhost:5175`.


## Put the website online (once)

Everything is ready in the repository (`site/` and `wrangler.site.jsonc`); only the Cloudflare project has
to be created, once:

1. Cloudflare dashboard → **Workers & Pages** → **Create** → **Import a repository**.
2. Choose your GitHub account and the **prime-reader** repository → **Next**.
3. **Project name:** `prime-reader-site` (it must match the name in `wrangler.site.jsonc`).
4. **Build command:** leave empty. **Deploy command:** `npx wrangler deploy -c wrangler.site.jsonc`.
   **Path / root directory:** `/`.
5. *(Optional, under Advanced)* **Build watch paths:** include `site/*` and `wrangler.site.jsonc`, so the
   site only rebuilds when it changes.
6. **Save and Deploy.** The site appears at `https://prime-reader-site.engineering-willy-mutesa.workers.dev`.

From then on every push to `main` updates both the reader and the website. Every "Open the reader"
button on the site goes to the reader's address, set once on `<body data-reader="…">` in
`site/index.html` (change it there if the reader gets its own domain).

## Where data is saved

In your browser's IndexedDB, under the site `http://localhost:5175`, in the database `prime-reader`:

| Table | Holds |
|---|---|
| `readerFiles` | each imported PDF (the file itself), its name and the page you were on |
| `highlights` | marks: color, style (highlight, underline, strike-through), page, character range, quoted text |
| `drawings` | pen and marker strokes, in PDF points so they stay put at any zoom |
| `notebooks` | your notes: one free-form page of text per document |
| `readerNotes` | notes from earlier versions (moved into `notebooks` the first time a document opens) |
| `summaries` | summaries from earlier versions (kept; the summary page was removed) |

Nothing is sent anywhere. Clearing the site's data in the browser deletes everything. Other browsers and
profiles do not see it. Use **Download → Notes as PDF** or **Notes as Word** to keep a copy.

## How accurate is the selection?

PDFs carry text as positioned runs. To let the mouse select it, the Reader lays invisible text over each
page, and a selection becomes a character range on the page (not screen coordinates), so highlights follow
zoom and reload.

For every letter to sit exactly where the PDF prints it, the Reader uses fonts with the same letter widths
as the common PDF fonts: **Arimo** (Arial, Helvetica), **Tinos** (Times) and **Cousine** (Courier). Tests
check the positions against Helvetica's published letter widths and Courier's fixed width, to within one pixel.

Known limits:

- Fonts with other letter widths (for example TeX's Computer Modern) are stretched to the right total width
  per run of text. They are close, but a letter in the middle of a long run can be off by a few pixels.
- Bold and italic are drawn with the regular weight's widths, with the same per-run correction.
- The dictionary knows regular endings (-s, -ed, -ing, -er) but not irregular forms such as "went".
- Scanned PDFs have no text, so there is nothing to select (there is no OCR); pen, marker and
  notes still work on them.
- Documents made from text, HTML or Word use the standard PDF fonts, which cover Western European
  languages; other characters show as "?". Pictures inside Word documents and web pages are not kept.
- Some websites refuse automated readers or need a login; those links cannot be opened.
- Rotated pages and vertical text are not handled yet.
- All pages of a PDF are read when it opens, so a very long PDF takes a moment before it shows. Pages far from the window are not drawn.

## Test and build

```bash
npm test           # unit tests
npm run typecheck
npm run lint
npm run build
npm run e2e        # browser tests (Playwright): real mouse drags, highlight pixels, notes panel, dictionary, zoom
npm run check      # lint + typecheck + unit tests in one go
npm run docs:pdf   # rebuild the PDF copies of docs/
```

CI (`.github/workflows/ci.yml`) runs all of these on every push and pull request.

`tests/fixtures/make-sample-pdf.py` rebuilds the sample PDF. `scripts/build-dictionary.mjs` builds the
dictionary files; `npm run dev` and `npm run build` run it automatically (it skips itself when up to date).

## Layout

- `apps/reader`: the app shell (Vite + React).
- `packages/tool-reader`: the reader: pages, selection, notes, find, sidebar, tour, converter, exporters.
- `packages/pdf`: the only code that talks to PDF.js, plus the page-text and anchoring logic.
- `packages/storage`: the IndexedDB schema and migrations (append new versions, never edit shipped ones).
- `packages/core`: app context. `packages/design`: app-wide base styles, tokens and self-hosted fonts.
- `apps/desktop`: the macOS and Windows apps (Tauri 2), built by `.github/workflows/desktop.yml`.
- `scripts/check-release.mjs`: `npm run release:check` makes sure only production files are deployed.

## Security

- Strict Content-Security-Policy and security headers on every response (`apps/reader/public/_headers`).
- The site only talks to itself; fonts, dictionary and libraries are self-hosted.
- The link fetcher (`worker/proxy.js`) is locked down and its responses are sandboxed; a per-visitor
  rate limit can be switched on (`docs/ARCHITECTURE.md` §6).
- Report problems privately: see [SECURITY.md](SECURITY.md).

## Community
- **Wiki:** user guide, FAQ and roadmap — [github.com/wmutesa/readie-reader/wiki](https://github.com/wmutesa/readie-reader/wiki)
  (pages are edited in [`docs/wiki/`](docs/wiki) and published automatically).
- **Contribute:** [CONTRIBUTING.md](CONTRIBUTING.md) · [Code of Conduct](CODE_OF_CONDUCT.md) · [Support](SUPPORT.md)
- **Report:** bugs, ideas and questions through the issue templates; security problems privately
  ([SECURITY.md](SECURITY.md)).

## Documentation

The three documents in `docs/` are kept up to date with every change, and `npm run docs:pdf` rebuilds
their PDF copies in `docs/pdf/`. CI builds them too and attaches them to each run.

## License
Readie is **proprietary software** — © 2026 Willy Mutesa, all rights reserved. You may use the Readie
apps and read this code to report problems or contribute; copying, forking for use, redistribution,
hosting or reselling need a written (paid) agreement. See [LICENSE](LICENSE). Open-source components
keep their own licences (below).

## Third-party licenses

See `THIRD_PARTY_LICENSES.md`.
