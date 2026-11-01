---
title: PRIME Reader — Development and publishing tracker
subtitle: What is done, what is open, and what stands between today and public testing
---

# PRIME Reader — development and publishing tracker

> **Living document.** Update it in the same commit as any change that finishes, adds or changes a
> task, then run `npm run docs:pdf` (see `CLAUDE.md`). The PDF copy is in `docs/pdf/`.

| | |
|---|---|
| Last updated | 2026-11-01 |
| Stage | **Private alpha** → aiming for **public beta (web)** |
| Live reader | https://prime-reader.engineering-willy-mutesa.workers.dev (Cloudflare Workers, auto-deploys from `main`) |
| Website | Built in `site/`, **not online yet** (needs a second Cloudflare project — see "Blockers") |
| Repository | `wmutesa/prime-reader` (private) |
| Checks | lint, typecheck, 101 unit tests, 45 browser tests — all passing; CI runs them on every push |

## 1. Where things stand

### Done and live
- **Reading:** PDF in its original layout, sharp at any zoom (Retina), continuous scroll, single or two
  pages (close together, separate sheets), page previews with corner numbers, page box, fit-width,
  pinch and keyboard zoom, find in document, reopen where you stopped.
- **Marking up:** exact text selection (metric-matched text layer); highlight in 8 colors × light/strong;
  underline and strike-through (black ink in light mode, shown white in dark mode); pen and marker;
  an eraser that cuts strokes where it passes; clear page / clear all.
- **Notes:** one free-form page per document; *Note* quotes a passage with its page number; autosave;
  docked or floating panel; a first-time **"How to take good notes"** guide with a ready-made format.
- **Summary:** a paper page per page / range / whole document, autosaved.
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
- **Speed:** main bundle halved by loading the converter and PDF maker only when needed; long PDFs open
  in parallel batches (see `docs/LIMITS.md` for measurements).

### Not pushed / not online
- Everything in the repository is pushed to `main`; the reader auto-deploys.
- **Website not deployed** — its Cloudflare project has to be created once in the dashboard.
- **GitHub repository description/topics** — set them in GitHub → *About* (suggested text in §5).

## 2. Blockers before public testing

| # | Blocker | Why it matters | Who | Status |
|---|---|---|---|---|
| B1 | Create the website's Cloudflare project (`wrangler.site.jsonc`) | People need a page to learn about and find the reader | Owner (dashboard, 5 min) | Open |
| B2 | Turn on the link rate limit (`LINK_LIMITER` binding) | Stops one visitor using the link fetcher as a free proxy | Owner + dev | Code ready, binding not added |
| B3 | Privacy note and terms page | Required before strangers use it; explains local storage, the link fetcher and Cloudflare's logs | Owner (+ legal review) | Open |
| B4 | Feedback channel (email address or form) | Testers need a way to report problems | Owner | Open |
| B5 | Test by hand in Safari (Mac, iPad) and Firefox | Automated tests run in Chromium only | Dev | Open |
| B6 | "Export everything" backup (all documents, notes, marks as one file) and import | Data lives only in one browser; testers must be able to keep it | Dev | Open |
| B7 | Warn Safari users to install the app or keep visiting | Safari may clear a website's stored data after 7 days without a visit | Dev | Open |

## 3. Should fix soon (not blocking)

- **Faster opening of long documents:** show the first pages while the rest load (300 pages ≈ 3.5 s now).
- **Offline:** a service worker so the installed app opens without a connection.
- **Accessibility pass:** screen-reader labels for marks, focus order in the selection bar, contrast check of greys.
- **Non-Latin text in converted documents:** Cyrillic, CJK, Arabic, Hebrew show "?" (standard PDF fonts);
  embed Unicode fonts (larger files, and selection accuracy must be re-verified).
- **Notes:** clickable quotes that jump to their page; light formatting (bold, headings).
- **Error reporting:** opt-in, privacy-preserving crash reports (none today, by design).
- **Pen on iPad:** palm rejection (accept `pointerType === "pen"` while the pen tool is on).

## 4. Roadmap

| Phase | Goal | Main work |
|---|---|---|
| **1. Public beta (web)** | Strangers can use it safely | Blockers B1–B7, custom domain (optional), feedback loop |
| **2. Desktop and iPad apps** | Store-ready apps from the same code | Tauri 2 (see `docs/ARCHITECTURE.md` §9), native file access, offline, signing |
| **3. Accounts and sync** | Same library on every device | Optional accounts, end-to-end-encrypted sync (Cloudflare D1 / R2 / Durable Objects) |
| **4. Paid plans** | Sustainable product | Pricing, store purchases, licence checks |

## 5. Repository housekeeping

- Suggested GitHub description: *"PRIME Reader — a private, local-first reader for PDFs, Word files and
  web pages: exact markup, notes as a page, exports to PDF/Word/Google Docs."*
- Suggested topics: `pdf-reader`, `annotations`, `local-first`, `react`, `typescript`, `cloudflare-workers`.
- Releases: tag `reader-vX.Y.Z` and add an entry to `CHANGELOG.md`.

## 6. Update log (newest first)

| Date | Change |
|---|---|
| 2026-11-01 | Docs created (this tracker, limits, architecture); CI, security policy, security headers, sandboxed link fetcher, lazy-loaded converter, parallel page loading, persistent storage request. |
| 2026-11-01 | Corner page numbers (lighter), rounded controls, document list actions and search, dark-mode downloads, notes guide, intro video, guided tour, sample paper, website. |
| 2026-10-31 | Repository created as a standalone app from the WRIDER reader; Cloudflare deploy. |
