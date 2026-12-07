---
title: Readie — Development and publishing guide
subtitle: What is done, what is open, and what stands between today and public testing
---

# Readie — development and publishing guide

> [GitHub issue #24](https://github.com/wmutesa/readie-the-reader/issues/24) is the source of truth for
> launch requirements, verification evidence and the launch decision.

| | |
|---|---|
| Stage | Web beta preparation |
| Live website and reader | https://readie.engineering-willy-mutesa.workers.dev/ and https://readie.engineering-willy-mutesa.workers.dev/app/ |
| Deployment | Cloudflare Worker `readie`, deployed from `main` |
| Repository | [wmutesa/readie-the-reader](https://github.com/wmutesa/readie-the-reader), public |
| Checks | [GitHub Actions](https://github.com/wmutesa/readie-the-reader/actions) records the checks for each revision. |

## 1. Where things stand

### Done and live
- **Reading:** PDF in its original layout, sharp at any zoom (Retina), continuous scroll, single or two
  pages (close together, separate sheets), page previews with corner numbers, page box, fit-width,
  pinch and keyboard zoom, find in document, reopen where you stopped.
- **Marking up:** exact text selection (metric-matched text layer); highlight in 8 colors × light/strong;
  underline and strike-through (black ink in light mode, shown white in dark mode); the highlighter
  also draws freely like a marker; one rounded band per line; marks are removed only by the eraser
  (a click never changes them); a cursor of its own for each markup tool; pen and marker;
  an eraser that cuts strokes where it passes; clear page / clear all.
- **Notes:** one page per document in a light document editor on white paper (bold, italic, headings,
  bullets, numbering, boxes, dividers; downloads keep them); *Note* quotes a passage with its page number; autosave;
  docked or floating panel; a first-time **"How to take good notes"** guide with a ready-made format.
- **Dictionary:** WordNet, served by the site itself (no outside service).
- **Opening documents:** PDF, Word (.docx), HTML, Markdown, text, and any web link (fetched through the
  site's own Worker). Converted documents keep headings, bold/italic, links, nested lists, quotes,
  code, tables, pictures, page numbers, Greek letters and math signs.
- **Downloads (main formats):** notes as PDF, Word and "for Google Docs" (.docx); the document as PDF
  with marks drawn in, or as imported. **Downloads follow light/dark mode.**
- **Look and feel:** pure black-and-white themes (dark mode inverts the page); fully rounded controls
  and menus with soft animations; toolbar folds up on small windows; ⋯ menu; document list with
  per-document download/delete and search.
- **First-time users:** intro video on first open, guided tour with a built-in sample paper.
- **Install as an app:** web-app manifest and icons (Dock, taskbar, Home Screen).
- **Security:** strict Content-Security-Policy and other security headers on every response; fetched
  pages are sandboxed; long links refused; optional per-visitor rate limit ready to switch on.
- **Speed and sharpness:** main bundle halved (converter and PDF maker load only when needed); documents
  open progressively (first pages at once, the rest in the background — 3,000 pages fine); only pages
  near the window build text and marks; pages drawn at one canvas pixel per screen pixel, in strips when
  zoomed far in (see `docs/LIMITS.md`).
- **One palette:** nine hues × light/strong plus white and black, for every tool. The summary page was
  removed (old summaries are kept and still exported).

## 2. Launch verification

Track status in [issue #24](https://github.com/wmutesa/readie-the-reader/issues/24). The checklist includes
the link proxy, policies, feedback, browser and device checks, backup and storage retention. Before
distributing desktop builds, verify installer signing, notarization and first launch on real devices.
See [the device checklist](DEVICE_CHECKLIST.md).

## 3. Should fix soon (not blocking)

- **Jump far ahead in very long documents:** read the pages around a jump target first (today a jump
  past the pages read so far waits for background reading).
- **Offline:** a service worker so the installed app opens without a connection.
- **Accessibility pass:** screen-reader labels for marks, focus order in the selection bar, contrast check of greys.
- **Non-Latin text in converted documents:** Cyrillic, CJK, Arabic, Hebrew show "?" (standard PDF fonts);
  embed Unicode fonts (larger files, and selection accuracy must be re-verified).
- **Notes:** clickable quotes that jump to their page; test the editor by hand in Safari and Firefox
  (it uses the browser's rich-text commands).
- **Error reporting:** opt-in, privacy-preserving crash reports (none today, by design).
- **Pen on iPad:** palm rejection (accept `pointerType === "pen"` while the pen tool is on).

## 4. Roadmap

| Phase | Goal | Main work |
|---|---|---|
| **1. Public beta (web)** | Strangers can use it safely | Web launch requirements in issue #24 |
| **2. Desktop and iPad apps** | Store-ready apps from the same code | macOS and Windows built (Tauri 2, `apps/desktop`); next: signing, auto-update, native file dialogs, iPad |
| **3. Accounts and sync** | Same library on every device | Optional accounts, end-to-end-encrypted sync (Cloudflare D1 / R2 / Durable Objects) |
| **4. Paid plans** | Sustainable product | Pricing, store purchases, licence checks |

## 5. Repository housekeeping

Ready in the repository: `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SUPPORT.md`, `SECURITY.md`, issue
templates (bug, feature, question), a pull request template, `CODEOWNERS`, Dependabot, CI, and the wiki
pages in `docs/wiki/` (published by `.github/workflows/wiki.yml`).

To do on github.com (settings the tools here cannot change):
- **About:** description, website and topics (text below).
- **Wiki:** Settings → Features → Wikis on; then Wiki → *Create the first page* → Save, once. The
  workflow publishes `docs/wiki` from then on.
- **Discussions** (optional): Settings → Features → Discussions.
- **Labels:** add `good first issue` and `help wanted` (they exist by default on new repositories).
- **Licence:** done — proprietary, all rights reserved (`LICENSE`). Have it reviewed by a lawyer before
  selling licences.
- **Desktop downloads:** to let anyone download while the repository is private, create a public
  releases repository, set the variable `RELEASES_REPO` (owner/name) and the secret `RELEASES_TOKEN`
  (a token that can create releases there), and point `data-downloads` in `site/index.html` at it.
- **Signing:** Apple Developer ID + notarisation (macOS) and a Windows code-signing certificate.
- **Branch protection:** require the CI check on `main`.

- Suggested GitHub description: *"Readie — a private, local-first reader for PDFs, Word files and
  web pages: exact markup, notes as a page, exports to PDF/Word/Google Docs."*
- Suggested topics: `pdf-reader`, `annotations`, `local-first`, `react`, `typescript`, `cloudflare-workers`.
- Releases: tag `reader-vX.Y.Z` and add an entry to `CHANGELOG.md`.

## 6. Update log (newest first)

| Date | Change |
|---|---|
| 2026-12-05 | Launch audit in issue #24. Added local backup and restore, transaction-safe library changes, and a metadata-only document list. Updated public repository links and privacy disclosures. |
| 2026-11-02 | Desktop: notes folder — one combined PDF and/or Word file in a folder the user chooses, updated automatically (2 s after a change). Desktop-only (`@readie/desktop`, Tauri dialog and fs plugins). Runtime not yet tested on a Mac or PC; checked by the desktop build and unit tests. PR #10 (download-artifact 8) merged. |
| 2026-11-03 | Fixed: notes-folder dialog had no background (its colour variables were scoped to the reader, which it now sits outside). Added to the same rule lists as the tour. |
| 2026-11-08 | Imported PDFs: their own highlights, underlines, strike-throughs and ink become Readie marks once (new `markImports` store, migration 6), so the eraser can clear them. Pages are drawn without the PDF's own markup. Export strips it. |
| 2026-11-13 | Phones: the reader toolbar is one row (320–393 px checked). Single page, Two pages, zoom and Find moved into ⋯ → Reading; the page-sidebar button and search box are out of the bar's row. Phone browser test updated. |
| 2026-11-08 | Storage: early warning at 80% full (browser estimate), checked on open and after saves. |
| 2026-11-08 | `readie-site` Worker deleted (owner). Redirect worker, `wrangler.site.jsonc` and `deploy:site` removed; host check allows only the `readie` address. |
| 2026-11-04 | Web: home page and web app merged on the `readie` Worker (home `/`, app `/app/`); `readie-site` redirects. Desktop apps on hold (home page card, manual-only desktop build). Opening a document: centred card overlay. Storage full: detected, warned, and the open fails with a clear message. Startup 0.09–0.13 s, app code 152 kB gzip (unchanged). Browser suite 55/55, unit 115. Not yet checked on real phones, Safari or Firefox (see the checklist to come). |
| 2026-11-03 | Website shows the current desktop version; `npm run check:versions` (in `npm run release:check`) fails when it differs from the desktop app. |
| 2026-11-03 | Release 0.10.1 published as desktop-v0.10.1 (CI build and publish succeeded; sizes in LIMITS.md). Not yet run on a real Mac or PC. |
| 2026-11-03 | Desktop: traffic lights centred on the toolbar (Tauri traffic_light_position, macOS); folder dialog hides the tour card; intro video and poster re-recorded from the current app (1.4 MB). |
| 2026-11-03 | Release 0.10.0 published as desktop-v0.10.0 (CI build succeeded; stable names Readie-macOS.dmg, Readie-Windows-setup.exe, Readie-Windows.msi). Sizes measured and recorded in LIMITS.md. Not yet run on a real Mac or PC. |
| 2026-11-02 | Release 0.10.0 (web app and desktop app): desktop build with the title bar, folder step, folding toolbar and the readie names. Published as desktop-v0.10.0 (stable file names). Sizes re-measured in LIMITS.md. |
| 2026-11-02 | Desktop app: toolbar is the title bar (Mac overlay title bar with traffic lights; Windows window buttons drawn in the toolbar). Web app unchanged. Checked in a browser with desktop markers, and by the desktop build; not yet on a real Mac or PC. |
| 2026-11-02 | Internal rename finished: `@readie/*` packages, `ReadieSchema`, `READIE_MIGRATIONS`, `readie-site-theme`. No old name remains in code. |
| 2026-11-02 | Desktop tour asks where notes go (folder step after the intro); reader toolbar can fold to a strip; internal names renamed to `readie` (IndexedDB `readie-reader`, prefs `readie:`, header `X-Readie`); project workflow skill in `.claude/skills/readie-workflow/`. |
| 2026-11-02 | Cloudflare workers renamed to `readie` and `readie-site`; all links updated. `npm run check:hosts` (in `npm run check`) keeps every workers.dev link in step with the wrangler names. Internal names (IndexedDB `prime-reader`, preference keys, package name) are unchanged so saved data is kept. |
| 2026-11-02 | Website: text links get a highlighter underline on hover and focus, ↗ on links that open a new tab, 3 px focus ring. |
| 2026-11-02 | Reader: fully rounded controls, one 22 px radius for floating surfaces, colors from palette tokens; notes page radius restored. |
| 2026-11-02 | Website: desktop downloads before the web-app install card, renamed "Add to Home Screen or Dock". |
| 2026-11-01 | Yellow "r." everywhere: site logo, favicons, web-app icons (icon-r-*), desktop icon; desktop 0.9.4. |
| 2026-11-01 | macOS Gatekeeper blocks the unsigned app ("Readie" Not Opened): instructions fixed (Open Anyway); notarization wired to Apple secrets (B8). Safari favicon: 192 px + yellow touch icon. |
| 2026-11-01 | Fixed: opening documents failed in older Safari (stream `for await` in PDF.js 6). Legacy PDF.js build + stream patch; reproduced and verified by imitating an older engine under the real CSP. Desktop 0.9.3. |
| 2026-11-01 | First WebKit run on a Mac: 50/52 pass, file opening works; PDF.js fonts, cmaps and decoders now served by the app; the reader page never scrolls sideways (Safari); desktop 0.9.2 published. |
| 2026-11-01 | Yellow-tile favicon (reader and site). Desktop: file drop and inline styles fixed for 0.9.2; WebKit test workflow added (Safari engine, used by the macOS app). |
| 2026-11-01 | First desktop builds green on GitHub (macOS universal .dmg 22 MB, Windows .exe and .msi 11 MB); release desktop-v0.9.1 published. Fixed a file-name case clash that only broke Mac/Windows builds. |
| 2026-11-01 | Desktop apps (Tauri 2) for macOS and Windows with a release workflow and site downloads; proprietary LICENSE; release check for production files; unused code and assets removed; dependencies updated; wiki posts. |
| 2026-11-01 | PDF.js 5 → 6 (supersedes Dependabot #9): wrapper updated, all tests pass, verified under the real CSP; bundle +12 kB compressed, worker 1.26 MB. |
| 2026-11-01 | Community files, issue/PR templates, CODEOWNERS, wiki pages + publishing workflow, package links, CI badge; Dependabot keeps TypeScript and Node types on their current majors. |
| 2026-11-01 | CI green again: Dependabot updates applied on main (TypeScript 7 deferred), Actions v7, text-position tolerance 1.5 px; highlight measured against its text. |
| 2026-11-01 | Website: yellow/black/white + light green palette, GitHub mark card, black FAQ card, footer without brand, links in new tabs, install from the site (manifest + app.html), bolder favicon, drawings on smaller windows. |
| 2026-11-01 | Website: black-and-white GitHub card; hero background drawings rebalanced (left drawing lower, two small drawings beside the buttons). |
| 2026-11-01 | Website: faint line drawings in the background either side of the hero (loose pages with a highlight; an open book, pencil and margin mark), drawn in on load; wide screens only. |
| 2026-11-01 | New logo ("r." mark, lowercase wordmark) and favicons; website rebuilt: solid palette, line icons, no emoji, drawn hero scene, How it works, CTA, renamed menu, no section lines. |
| 2026-11-01 | Website: Vercel-inspired top bar (links, Features menu, actions) and footer (columns, status, theme switch); colour-matched feature emoji; redesigned download cards; lighter "coming later"; no line above the privacy band. |
| 2026-11-01 | Renamed to **Readie** with a new logo (letterpress R in a bookplate frame) and icons; storage, repository and web addresses unchanged. Two-page view fixed in Safari (pages meet in the middle). No line under the top bars. Website: wider, emoji on features, animated line drawings. |
| 2026-11-01 | Website: logo + small theme switch + drop-down menu, even feature padding, section labels, highlighter details, privacy band hover, no colour glow; favicons for site and reader. Notes: resizable docked panel, one white sheet. |
| 2026-11-01 | Highlights perfected: one rounded band per line, centred; no click-to-edit or click-to-remove (eraser only); freehand highlighting on empty paper; own upward cursors for highlight, underline and strike. Notes became a light document editor on white paper (bullets, numbering, boxes, headings, dividers). |
| 2026-11-01 | Website live. Light mode by default (reader and site). Site: 3D scroll and pointer motion, reveal animations, highlighter ribbons, progress bar, light/dark switch. Reader: pointer cursors, springy presses, sliding tool pill, highlight sweep, card for documents that can't be opened, redesigned Document info, centred highlights and selection, new underline/strike icons, working find arrows on small screens, intro video with a music bed and sound switch. |
| 2026-11-01 | Website ready to go online: fresh screenshots of the current reader, a 404 page, exact Cloudflare steps; its "Open the reader" buttons link to the reader. |
| 2026-11-01 | Sharp pages at any zoom (whole-pixel sizes, off-screen drawing, strips), progressive opening for 3,000-page PDFs, text layers only near the window, fast page tracking; one palette with white and black; summary removed; matching search boxes; centered tool icons. |
| 2026-11-01 | Docs created (this tracker, limits, architecture); CI, security policy, security headers, sandboxed link fetcher, lazy-loaded converter, parallel page loading, persistent storage request. |
| 2026-11-01 | Corner page numbers (lighter), rounded controls, document list actions and search, dark-mode downloads, notes guide, intro video, guided tour, sample paper, website. |
| 2026-10-31 | Repository created as a standalone app from the WRIDER reader; Cloudflare deploy. |

### Optional web accounts

Readie uses GitHub OAuth for web sign-in. Register an OAuth app with a callback of
`https://<reader-host>/api/account/callback`, then configure Worker secrets
`GITHUB_OAUTH_CLIENT_ID`, `GITHUB_OAUTH_CLIENT_SECRET`, and `READIE_SESSION_SECRET`
(an independent random string of at least 32 characters). Test the callback on
the intended hostname before enabling sign-in for readers. The session expires
after one day. Documents, notes, and bookmarks belong to the browser library.
