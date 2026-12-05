---
title: Readie — Limits and performance report
subtitle: What it can and cannot do today, measured speeds, and the limits of the services it runs on
---

# Readie — limits and performance report

> **Living document.** Re-measure and update it when a change affects speed, size, formats or hosting
> (see `CLAUDE.md`). PDF copy in `docs/pdf/`.

Last updated: 2026-11-01

## 1. Measured speed

Production build served by Cloudflare's own runtime (`wrangler dev`), Chromium, desktop window
1440 × 900, on the development machine. Times are from a warm cache (second visit) unless noted; a
first visit over the internet adds download time for the files below.

| What | Time |
|---|---|
| Page loads (DOMContentLoaded) | ≈ 0.13 s (first ever visit ≈ 0.4 s) |
| Ready to use (start screen shown) | ≈ 0.2 s |
| Open the 2-page sample paper | ≈ 0.85 s |
| Open a 300-page PDF — first page shown | ≈ 0.9 s (all pages read in the background in ≈ 4 s) |
| Open a 3,000-page PDF — first page shown | ≈ 1.4 s (all pages read in the background in ≈ 11 s) |
| Search a 300-page / 3,000-page PDF | ≈ 0.15 s / ≈ 0.7 s |
| Jump to page 240 of 300 / 2,400 of 3,000 | ≈ 0.1 s / ≈ 0.6 s |
| Scrolling while a 3,000-page PDF loads | steady (frame gaps p50 33 ms, p95 50 ms in a headless browser) |
| Text pieces kept in the page at once | ≈ 40–90 (only pages near the window), whatever the document's length |
| Convert an HTML page (2 pages, table, picture) | ≈ 0.45 s |
| Convert a Word file | ≈ 0.5 s (first time includes loading the Word reader) |
| Download "document with my marks" | ≈ 0.35–0.4 s |
| Download notes as Word | ≈ 0.4 s |
| Memory in use | ≈ 23 MB (small document), ≈ 31 MB (300 pages), ≈ 140 MB (3,000 pages) |
| Page sharpness | One canvas pixel per screen pixel at every zoom (strips of ≤ 4 M pixels, e.g. 5 strips at 300 % on Retina) |

Download sizes:

| File | Size (compressed) | When it loads |
|---|---|---|
| App code (`index-*.js`) | 471 kB (150 kB) | Always |
| Styles | 65 kB (12 kB) | Always |
| PDF.js (legacy build, for older Safari) | 487 kB (148 kB) + worker 1.32 MB | Always (needed to show a page) |
| Converter + PDF maker (`convert-*.js`) | 439 kB (183 kB) | Only when a non-PDF is opened or a PDF is downloaded |
| Word reader (mammoth) | 299 kB (88 kB) | Only when a Word file is opened |
| Word writer (docx) | 335 kB (96 kB) | Only when notes are downloaded as Word |
| Dictionary | 18 MB in 543 small files | One small file per looked-up letter pair |
| Intro video (with music) | 1.4 MB | Only when the intro is shown (re-recorded on 2026-11-03 from the current web app) |

Total deployed: 892 files, 24 MB (Cloudflare allows 20,000 files and 25 MiB per file).

## 2. Documents

| Limit | Detail |
|---|---|
| Formats | PDF, Word (.docx), HTML, Markdown, plain text, web links. **Not:** old Word (.doc), PowerPoint, Excel, EPUB, picture files on their own. |
| Scanned PDFs | No OCR: a scanned page is a picture, so there is no text to select, search or define. Pen, marker and notes still work. |
| Protected PDFs | Open for reading; "document with my marks" may fail if the PDF forbids changes (the original and notes still download). |
| Converted documents | Typeset with the standard PDF fonts (Times, Helvetica, Courier) plus Symbol for Greek letters and math signs — this keeps selection exact. Characters outside Western European text (Cyrillic, Chinese, Japanese, Korean, Arabic, Hebrew, emoji) become "?". Layout is re-flowed, not a copy of the original page design. |
| Word files | Text, headings, bold/italic, lists, tables and pictures come through; page layout, columns, headers/footers, comments, tracked changes and equations do not. |
| Web links | Pages that need JavaScript, a login or a cookie banner may come out empty or partial. Up to 16 pictures per page are kept (8 MB each). Links to private or local addresses are refused. |
| Link fetching | The site waits up to 25 s for a site to start answering; files over 50 MB are refused. |
| Very long documents | Open at once; all pages' text is then read in the background (≈ 11 s for 3,000 pages). Until a page is read, search does not cover it, a jump to it waits for it, and "document with my marks" waits for the whole document. |

## 3. Storage (on the device)

- Each browser profile, browser, device and site address has its own IndexedDB library.
  Clearing site data deletes that library. Private browsing may discard data when the session ends.
- Readie requests persistent storage where available. Browsers decide whether to grant it, and
  storage quotas and automatic cleanup vary with the browser, device and available space.
- In Safari, WebKit's tracking-prevention settings can remove script-writable storage after periods
  without interaction. Home Screen web apps have separate storage and different retention behavior.
  Verify the library before relying on a new install.
- Use **Documents → Download library backup** and store the file somewhere private. Restore it from
  the start screen of an empty library. Backups are unencrypted and contain documents and notes.
  Very large libraries can require substantial memory to create or restore a backup.

## 4. Browsers and devices

| | Status |
|---|---|
| Chrome, Edge (desktop) | Tested automatically (Chromium) |
| Safari (Mac), Safari (iPad/iPhone) | Latest WebKit tested on GitHub's Macs (Actions → WebKit). Older Safari: PDF.js's legacy build plus a small stream patch (opening failed with "undefined is not a function" before); checked by imitating an older engine in Chromium. Manual check on an older Mac still recommended. |
| Firefox | Expected to work; manual testing pending |
| Touch and pen | Pointer events, so touch and Apple Pencil draw; no palm rejection yet |
| Notes folder (desktop) | Combined notes are rebuilt and written 2 s after the last change. Not yet measured: the cost grows with the number of documents and pages (PDF generation and Word packing run in the app). The folder must be writable; if not, the status line says so. |
| Desktop apps | macOS 11+ (universal) and Windows 10/11, built by CI on `desktop-v*` tags (≈ 10 min). Download (0.10.1, measured from the release): macOS .dmg 25.7 MB (universal, two builds in one), Windows setup .exe 12.5 MB, .msi 12.9 MB; most of it is the built-in dictionary and PDF.js data. Not signed yet (first-run warning). Separate library from the browser. Downloads on the site work once releases are public (public repository, or `RELEASES_REPO` set to a public releases repository). |
| Small screens | Toolbar folds up; notes become a drawer below ~720 px |

## 5. Hosting limits — is Cloudflare enough?

**Yes for the public beta and well beyond.** The reader is static files plus one tiny Worker; all heavy
work (rendering, converting, exporting) happens on the user's device, so server load barely grows
with users.

| Cloudflare Workers | Free plan | Paid plan ($5 / month) |
|---|---|---|
| Static files (the app itself) | Free, unlimited requests | Same |
| Worker requests (only `/api/fetch`, i.e. opening web links) | 100,000 / day | 10 million / month included |
| CPU time per Worker request | 10 ms (the link fetcher streams, using ~1 ms) | Up to 30 s (5 min configurable) |
| Files per deployment | 20,000 (we use 698) | 100,000 |
| Largest file | 25 MiB (largest is the 1.3 MB PDF.js worker) | Same |

Watch-outs: the free plan's daily Worker limit applies only to link opening; past it, links fail
until the next day (the reader itself keeps working). Move to the paid plan when beta traffic
grows, and switch on the rate limit (B2) before announcing the beta. For accounts and sync later,
Cloudflare also has a database (D1), file storage (R2) and real-time rooms (Durable Objects), so no
second provider is needed.

## 6. Security limits (known and accepted for now)

- No accounts, so nothing to steal on the server — but also no recovery if the device's data is lost.
- The link fetcher is a public endpoint (protected by a custom header, private-address blocking, a
  link-length limit and sandboxed responses; rate limit pending — B2).
- Development tools (ESLint's dependency chain) have moderate advisories; they are not shipped to users.
  The shipped app has **no known vulnerabilities** (`npm audit --omit=dev`).
