# PRIME Reader

A private reader for PDFs. Read the original layout, select text exactly, highlight it in four colors,
take notes and margin comments, search, and write a summary in your own words. Everything stays on
your own device: no account, no server, no tracking.

## What it does

- **Sharp pages, like Preview.** Pages are drawn at your screen's full density (twice as sharp on a Retina
  Mac), and redrawn when you zoom, so a PDF looks as crisp as the original.
- **Exact selection.** Drag across words, lines or pages; double-click a word. The selection lands on the
  letters you see (see "How accurate is the selection?").
- **Highlights under the ink.** Four colors (no meanings). The page is drawn on top of the color with a
  multiply blend, the way a real highlighter works, so the text stays black. Click a highlight to change its
  color, add a note to it, or remove it.
- **Notes in a floating panel.** Select text and press **Note**, or press **+** for a note on the whole page.
  Notes show as "p.4 · l.9" with the quoted text. Drag the panel anywhere by its header (or move it with the
  arrow keys on its grip), resize it from the corner; it stays where you put it.
- **Define** shows dictionary definitions from WordNet, served by this site itself (no outside service), and
  finds regular forms ("jumps" → "jump"). On a Mac you can also Force Click a word, or right-click it and
  choose **Look Up**, for Apple's Dictionary. A web page cannot open Apple's or Windows' dictionaries itself.
- **Zoom.** Trackpad pinch (or Ctrl + scroll) zooms around the pointer; ⌘+ / ⌘− / ⌘0 (Ctrl on Windows);
  toolbar buttons; **Fit width** is the default (up to a comfortable 160%).
- **Search** the document: case-insensitive, finds phrases across line breaks, steps with Enter / Shift+Enter.
  `Ctrl/⌘ + F` focuses it.
- **Pages rail** with a dot on pages that have notes; page box ("1 / 12"); reopens where you stopped.
- **Summary** (toolbar): write in your own words per page, page range or whole PDF; drafts autosave.
- **Download notes as Markdown** (notes, highlights and summaries).
- **Documents menu** (click the title): switch PDFs, import (or drag a PDF onto the window), remove one with its notes.
- Light and dark mode follow your system.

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

## Where data is saved

In your browser's IndexedDB, under the site `http://localhost:5175`, in the database `prime-reader`:

| Table | Holds |
|---|---|
| `readerFiles` | each imported PDF (the file itself), its name and the page you were on |
| `highlights` | color, page, character range and the quoted text |
| `readerNotes` | your notes (comments from earlier versions are kept and shown as notes) |
| `summaries` | your summaries, one per page, range or whole PDF |

Nothing is sent anywhere. Clearing the site's data in the browser deletes everything. Other browsers and
profiles do not see it. Use **Download notes as Markdown** to keep a copy.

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
- Scanned PDFs have no text, so there is nothing to select (there is no OCR).
- Rotated pages and vertical text are not handled yet.
- All pages of a PDF are read when it opens, so a very long PDF takes a moment before it shows. Pages far from the window are not drawn.

## Test and build

```bash
npm test           # unit tests
npm run typecheck
npm run lint
npm run build
npm run e2e        # browser tests (Playwright): real mouse drags, highlight pixels, notes panel, dictionary, zoom
```

`tests/fixtures/make-sample-pdf.py` rebuilds the sample PDF. `scripts/build-dictionary.mjs` builds the
dictionary files; `npm run dev` and `npm run build` run it automatically (it skips itself when up to date).

## Layout

- `apps/reader`: the app shell (Vite + React).
- `packages/tool-reader`: the reader: pages, selection, notes, comments, find, sidebar, summary.
- `packages/pdf`: the only code that talks to PDF.js, plus the page-text and anchoring logic.
- `packages/storage`: the IndexedDB schema and migrations (append new versions, never edit shipped ones).
- `packages/core`: app context. `packages/design`: base styles, fonts, Overlay and Segmented.

## Licenses

See `THIRD_PARTY_LICENSES.md`.
