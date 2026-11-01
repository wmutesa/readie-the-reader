# PRIME Reader

A private reader for PDFs. Read the original layout, select text exactly, highlight it in four colors,
take notes and margin comments, search, and write a summary in your own words. Everything stays on
your own device: no account, no server, no tracking.

## What it does

- **Exact selection.** Drag across words, lines or pages. The selection and the highlight sit on the
  letters you see (see "How accurate is the selection?" below).
- **Four highlight colors** (no meanings). They survive zoom and reload, and are found again if the text moves.
- **Notes and comments.** Select text, press **Note**, and save it as a *Note* (goes to the sidebar list as
  "p.4 · l.9") or a *Comment* (stays in the margin beside the line, with a connector, replies and resolve).
  The **+** button writes a note about a whole page.
- **Find in document.** Case-insensitive, finds phrases that run onto the next line, counts matches, steps
  with Enter / Shift+Enter or the arrows. `Ctrl/⌘ + F` focuses it. `Esc` clears it.
- **Pages rail** with a dot on every page that has notes or comments; click to jump.
- **Page jump** ("Page 4 of 12"), **zoom** (− / + / **Fit width**, the default), and it reopens on the page where you stopped.
- **Sidebar** with Notes, Comments and Highlights. Highlights filter by page and color, jump to the exact text,
  copy and remove.
- **Add summary.** Write in your own words for the current page, a page range or the whole PDF. Drafts
  autosave. PRIME Reader never writes, fixes or grades it for you.
- **Download notes as Markdown**: notes, comments with replies, highlights and summaries.
- **Library.** Import several PDFs (button or drag and drop), switch between them, remove one with its notes.
- Light and dark mode follow your system.

**Define** shows a card, but no dictionary is installed yet. **Check my understanding** is switched off.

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
| `readerNotes` | notes and comments, with their replies and resolved state |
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
- Scanned PDFs have no text, so there is nothing to select (there is no OCR).
- Rotated pages and vertical text are not handled yet.
- All pages of a PDF are read when it opens, so a very long PDF takes a moment before it shows. Pages far from the window are not drawn.

## Test and build

```bash
npm test           # unit tests
npm run typecheck
npm run lint
npm run build
npm run e2e        # browser tests (Playwright): real mouse drags, notes, comments, find, summary, export
```

`tests/fixtures/make-sample-pdf.py` rebuilds the sample PDF.

## Layout

- `apps/reader`: the app shell (Vite + React).
- `packages/tool-reader`: the reader: pages, selection, notes, comments, find, sidebar, summary.
- `packages/pdf`: the only code that talks to PDF.js, plus the page-text and anchoring logic.
- `packages/storage`: the IndexedDB schema and migrations (append new versions, never edit shipped ones).
- `packages/core`: app context. `packages/design`: base styles, fonts, Overlay and Segmented.

## Licenses

See `THIRD_PARTY_LICENSES.md`.
