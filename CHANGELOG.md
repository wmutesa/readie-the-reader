# Changelog

## Unreleased
- Website: up-to-date screenshots, a "page not found" page, and step-by-step setup to put it online.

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
