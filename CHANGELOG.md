# Changelog

## Unreleased
- Download a full library backup from Documents and restore it in an empty library.
- Keep document deletion and legacy notes migration atomic. List saved documents without loading their PDFs.
- Phones: the toolbar is one row. Single page, Two pages, zoom and Find are in the ⋯ menu under Reading, and the page-sidebar
  button and search box no longer take up space in the bar. Every control fits the screen, from 320 px wide.
- Notes: two highlight colours (yellow and green), each in a light and a solid tone, shown as buttons in the toolbar. The same
  button highlights, switches the colour of an existing highlight, or removes it when it is the colour already there.
- Notes: a highlight palette with nine colours, each in a light and a solid tone. Pressing the colour of the text that is
  already highlighted removes the highlight (the separate clear button is gone). The notes card has no visible scroll bar.
- Notes: remove a highlight in the notes, with the text selected or with only the cursor inside it (Clear highlight in notes).
- Opening a PDF is quicker again: the import of its own marks runs in the background after the document is shown.
  Nothing is removed by opening a file; a PDF's marks are cleared only when you choose to, with the eraser.
- Imported PDFs: the highlights, underlines, strike-throughs and ink a PDF already carries become Readie marks when the
  file is first opened. The eraser clears them like any other mark, and the text and page quality stay as they were.
  "PDF with my annotations" leaves out the PDF's own markup, so an erased mark does not come back in the download.
- Notes: highlight text in the notes (yellow, green or pink, and remove). The highlight is kept when the notes are saved.
  The PDF and Word downloads do not show the highlight yet; the text is kept.
- The selection bar and the Define card are measured after they show and kept inside the window: above the selection when
  there is room, otherwise below, pinned to the edges on small windows. Their colours come from palette tokens.
- Storage: Readie warns when the browser's space for it is 80% full (before anything fails), and says so again when
  space runs out.
- Public site, private repository: the home page has search and social-preview tags, a canonical address and a
  structured-data description (free, no account). `robots.txt` and `sitemap.xml` let search engines index the home
  page; the web app is not indexed. The home page no longer links to the private repository or its releases.
- The old website Worker (`readie-site`) is deleted; its redirect and config are removed from the repository.
  Its address no longer answers: use https://readie.engineering-willy-mutesa.workers.dev/ instead.
- Web: the home page and the web app are one site on one Cloudflare Worker (`readie`): the home page at `/`, the app at
  `/app/`. The old website address redirects to the same paths. Installed copies that opened `/` now show the home page;
  install the web app again from `/app/` (or Dock/home screen) to get the new address.
- Desktop apps are on hold: the home page says so, and the desktop build runs only by hand.
- Opening a document shows a card in the middle of the screen while it opens, instead of a bar under the top bar.
- Storage: when the browser has no room left, Readie says so (a warning under the toolbar, and a clear message when a
  document cannot be opened) and keeps working; a save that succeeds clears the warning.

## 0.10.2 — 2026-11-03
- Desktop app: the notes-folder dialog had no background and used the wrong font, because it sat outside the reader's
  colour scope after it moved up to the reader view. It now uses the reader's colours.
- Website: the desktop download section shows the current desktop version, and the release check fails if the site
  falls behind the desktop app. The download buttons already fetch the newest release.

## 0.10.1 — 2026-11-03
- Desktop app (macOS): the traffic-light buttons sit in the middle of the toolbar row, as in Word.
- Desktop app: the notes-folder card no longer shows on top of the tour; the tour waits behind the folder dialog and resumes.
- Intro video re-recorded from the current app (new toolbar, notes and markup); poster from the sample paper.

## 0.10.0 — 2026-11-02
- Desktop app 0.10.0: the toolbar is now the window's title bar, as in Word. On a Mac the traffic-light buttons sit
  on the toolbar row; on Windows the toolbar has its own minimize, maximize and close buttons. The web app is unchanged.
- Every internal name now says readie: packages `@readie/*`, `ReadieSchema`, `READIE_MIGRATIONS`, the site's theme key
  `readie-site-theme`. No change for users except the saved-data names noted above.
- Desktop app: the first-run tour now asks where notes are saved, right after the intro (Choose folder…, or skip).
  It can be changed any time from ⋯ → Notes folder.
- Reader: the top toolbar can fold to a thin strip (Hide toolbar / Show toolbar) for more room to read. Remembered.
- Saved data is named `readie`: the local database is now `readie-reader` and preferences use `readie:`.
  Documents saved under the old name are not shown any more (accepted for now). The link fetcher
  takes only the new `X-Readie` header.
- Project workflow skill for contributors: `.claude/skills/readie-workflow/`.
- Cloudflare workers renamed to `readie` (reader) and `readie-site` (website). Every link in the site, README, wiki, docs, desktop build and tests now uses the new addresses. `npm run check:hosts` fails if any workers.dev link does not match the names in `wrangler.jsonc` and `wrangler.site.jsonc`, so a future rename is caught in the same change.
- Website: text links show a highlighter stroke on hover and keyboard focus; links that open a new tab get a small ↗ arrow; focus ring is 3 px. Reduced motion stops the stroke animation.
- Desktop app: **Notes folder…** (⋯ menu). Choose a folder and the formats (PDF, Word/Google Docs). All
  documents’ notes go into one combined file per format, updated a moment after each change: notes typed,
  marks made or removed, documents removed. The web app does not offer it (a browser cannot write to a folder).
- Reader: fully rounded controls (buttons, search, page and zoom fields, menus, segmented controls,
  selection bar, tour buttons); cards and floating panels share one 22 px radius; the notes page is a
  rounded sheet again. Colors come from palette tokens (highlighter hues, warning ink, paper, faint text)
  instead of repeated hex values, so light and dark modes stay consistent.
- README rewritten: shorter, current downloads, run and privacy sections; old hosting steps removed.
- LICENSE reformatted for readability (same terms): at-a-glance table, numbered sections.
- Links point at the renamed repository, `wmutesa/readie-reader` (site downloads, README, wiki, package).
- Website downloads: Web app, Desktop apps, then "Add to Home Screen or Dock" (the web-app install,
  renamed and explained: no download, needs a connection to start).
- The yellow "r." is now the logo everywhere: website header, favicons, the installed web app's icons
  (new file names so installs refresh) and the desktop app icon (desktop 0.9.4).
- macOS: clearer first-open steps (System Settings → Privacy & Security → Open Anyway; right-click →
  Open no longer works on recent macOS). The desktop workflow signs and notarizes the Mac app as soon as
  the Apple Developer secrets are added.
- Safari favicon: a large yellow icon (192 px) and a yellow Safari touch icon, so Safari stops showing
  the old black one.
- **Fix: documents failed to open in Safari** ("undefined is not a function"). PDF.js 6 reads page text
  by looping over a stream, which older Safari cannot do; Readie now adds that ability where it is
  missing and uses PDF.js's legacy build (more features for older browsers). Desktop 0.9.3 has the fix.
- Safari: the reader no longer scrolls sideways on a narrow window.
- PDF.js gets its fonts, character maps and image decoders from the app itself: converted documents use
  the right fonts in Safari and the desktop app, and scanned PDFs with JPEG 2000 / JBIG2 images show
  them (WebKit warned they were missing).
- New favicon for the reader and the website: a black "r." on a light-yellow tile, with new file names
  so browsers drop the old cached icon.
- Desktop 0.9.2: dropping a document on the window works (Tauri no longer takes the drop), and the
  app's security policy keeps inline styles working (Tauri no longer adds hashes to style-src, which
  made the browser ignore them).
- A WebKit test run on GitHub's Macs (Actions → WebKit) checks Safari's engine, which the macOS app uses.
- Fix: two files differing only by letter case (App.tsx, app.ts) broke builds on macOS and Windows;
  renamed to appConfig.ts, and the release check now refuses such names.
- **Readie for macOS and Windows**: a Tauri 2 desktop app (universal .dmg; .exe and .msi), built on
  GitHub for each `desktop-v*` tag; download buttons on the website. Web links in the app go through
  the reader's link fetcher, which now answers the desktop apps (and only them) across origins.
- **Licence**: Readie is proprietary, all rights reserved (LICENSE); contribution terms in CONTRIBUTING.
- **Production vs development**: `npm run release:check` (and CI) make sure only production files are
  deployed; the split is documented in the architecture doc.
- Clean-up: removed eight unused design components, the avatar images, unused design tokens and four
  unused functions; small dependency updates (eslint, globals, fake-indexeddb, lucide-react, docx).
- Wiki: News, Release notes, Download for macOS and Windows, and License pages.
- PDF.js 6 (the page renderer): no eval at all, documents released through the loading task; checked
  under the production security headers (render, select, mark up, download).
- Repository ready for contributors: contributing guide, code of conduct, support page, issue templates
  (bug, feature, question), pull request template, code owners, a CI badge, package links, and a wiki
  (pages in `docs/wiki/`, published automatically).
- Maintenance: lucide-react 1.64, docx 9.15, react-router 8.5.1, typescript-eslint 8.72.1, marked 18;
  GitHub Actions checkout, setup-node and upload-artifact v7 (no more Node 20 warnings). TypeScript 7
  waits until typescript-eslint supports it. The text-position test allows 1.5 px so CI passes on
  GitHub's browser build.
- Website: yellow, black and white lead, with light green as the only other color (no pink, blue,
  orange or purple); GitHub's own mark on a black-and-white card with an inverted button; a light green
  "coming later" card; a black "still curious" card; no logo or name in the footer; every link to the
  reader opens in a new tab.
- Install Readie right from the website: an Install button (Chrome, Edge) and on-page steps for Safari
  on Mac, iPad and iPhone; the installed app opens the reader.
- A bolder "r." favicon that reads at 16 px (site and reader), with new addresses so browsers refresh it.
- Background drawings now also show, smaller, on narrower windows.
- Website: the GitHub card is black and white only (white in dark mode); the hero's background drawings
  are balanced, with the left drawing a little lower and two small ones beside the buttons (a pen with
  a highlight; quotation marks and a bookmark).
- Website: faint line drawings in the background either side of the headline (loose pages with a
  highlight on the left; an open book, a pencil and a margin mark on the right) draw themselves in on
  load, on wide screens.
- New logo: a lowercase letterpress "r" with a solid yellow dot on a flat ink tile, and a lowercase
  "readie" wordmark; the name is written "Readie" in text. Favicons and app icons (with a full-bleed
  maskable icon) match the new logo.
- Website rebuilt in a calmer style (references: Granola, Qoder): one palette of solid colors (no
  gradients), each with one meaning; line icons in tinted tiles everywhere, no emoji; a drawn reading
  scene instead of a screenshot of the reader; a strip of formats, a "How it works" section, feature
  cards, a closing call to action; clearer menu names (Product, How it works, Privacy, FAQ · Download,
  Start reading); no dividing lines between sections; a matching 404 page.
- Website, after vercel.com: a top bar with links (soft pill hovers), a Features menu with all six
  features and a preview of the reader, and Install / Open the reader buttons (a menu on phones); a footer
  with the brand, a "your files stay on your device" status, link columns and a Light / Dark switch.
- Feature emoji now match their section colors, each in a tinted tile. The download cards each have a
  soft color: a checklist on the web app, install steps as friendly rows ("This device" marked), and a
  gently glowing "coming later" card and source card. No line between the features and the privacy band.
- The wordmark is its own file (`site/wordmark.svg`), so the page is a third of its former size.
- **New name and logo: Readie.** The mark is a 17th-century letterpress "R" (IM Fell English, open font
  licence) in a bookplate double frame on a modern flat rounded square, with a highlighter swash; the
  wordmark is Readie in the same face. New favicons and app icons for the site and the reader. Saved
  documents and notes are kept (storage names did not change).
- Two pages side by side always meet in the middle (Safari had left a wide gap between them).
- No line under the reader's top bar or the site's top bar: they flow into the page.
- Website: wider layout, an emoji on each feature, line drawings that draw themselves in (a laptop with
  a padlock in the privacy band; a notebook with a question and a pencil beside the FAQ).
- Website: the top bar is just the logo, a smaller light/dark switch (icon exactly centred) and a menu
  that drops down; even padding in the feature grid; section labels and serif headings set apart from
  calmer body text; highlighter strokes sweep under key words; the privacy band responds on hover (chips
  fill with their color, the stroke changes); the blurred colour glow and glare are gone; favicons
  (ICO, PNG, SVG) for every browser, also in the reader.
- Notes: the docked panel stretches from its left edge (or with the arrow keys) and remembers its width;
  header, formatting bar and page are one white sheet.
- Highlights: one soft rounded band per line (no seams or border lines between words), centred on the
  letters; clicking a mark no longer opens a bar or removes it — only the eraser removes marks; the
  highlighter also draws freely like a marker on empty paper; strike-through sits at the middle of the
  lower-case letters.
- Cursors: Highlight, Underline and Strike through each have their own upward arrow cursor with a badge.
- Notes: a light document editor on a white paper page — bold, italic, headings, bullets, numbering,
  boxes, dividers, Markdown-style shortcuts; downloads keep the formatting. Older plain-text notes open as
  paragraphs.
- Tests: `PW_CHROMIUM` lets the browser tests use an already-installed browser.
- Website live; light by default with a light/dark switch; 3D scroll and pointer motion, reveals,
  drifting highlighter ribbons, springy buttons, tilting cards, a reading-progress bar; a 404 page.
- Reader: light by default; pointer cursors and springy interactions; sliding tool pill; highlights sweep
  in; new underline and strike-through icons; highlights and selection centred on the letters; find's
  arrows work on small screens (and a clear button); a helpful card when something can't be opened;
  redesigned Document info; intro video with music and a sound switch.

## 0.9.1 — 2026-11-01
- Pages are pin-sharp at every zoom (one canvas pixel per screen pixel; strips when zoomed far in) and
  never flash blank while zooming.
- Large documents open at once and fill in in the background (tested with 3,000 pages); far pages stay
  light, scrolling stays smooth, the page box always shows the whole document.
- One color palette: nine hues in light and strong tones plus white and black, for every tool.
- The summary page is removed. Find and document search share one style (no box while typing). Tool
  icons are exactly centered. No dot on the Notes button.

## 0.9.0 — 2026-11-01 (private alpha)
- Reader: PDF, Word, HTML, Markdown, text and web links; exact selection; highlight, underline,
  strike-through, pen, marker, eraser; notes as a page with a note-taking guide; summaries; dictionary.
- Downloads: notes as PDF, Word, Google Docs; document with marks or as imported; dark-mode downloads.
- Design: pure black-and-white themes, rounded controls, folding toolbar, document list with actions.
- First-time users: intro video, guided tour, sample paper. Installable as an app.
- Security headers and CSP, sandboxed link fetcher, rate-limit hook. Lazy-loaded converter,
  parallel page loading, persistent storage request.
- Website in `site/`. Docs: development tracker, limits report, architecture (Markdown + PDF).
