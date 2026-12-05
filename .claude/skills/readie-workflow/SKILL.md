---
name: readie-workflow
description: Work on Readie (a private, local-first reader for PDFs, Word files and web pages, with a website and macOS/Windows apps) step by step, with the owner reviewing and approving each step. Use for any Readie feature, fix, design change, release, website change, docs change or GitHub/Cloudflare task. Covers the project brief and ideas, the approval checkpoints, the checks to run, and the lessons from building it.
---

# Readie workflow

Readie is built in small steps with the owner (Willy) reviewing and approving. Your job is to move
each step forward, show the evidence, and stop at each checkpoint until he approves or adds information.

## 1. Read before you change anything

Read these in the repo (they are the source of truth; this file only points to them):

- `CLAUDE.md`: project rules (local-first, no third-party services, wrapped libraries, append-only
  storage migrations, strict CSP, pure black-and-white UI, rounded controls, commit rules).
- `docs/DEVELOPMENT.md`: what is done, what is open, the dated update log. Update it in every change.
- `docs/ARCHITECTURE.md`: packages, data model, desktop app, worker, security.
- `docs/LIMITS.md`: measured sizes, speeds and limits. Re-measure any number you touch.
- `CHANGELOG.md`: user-facing changes under "Unreleased".
- `CONTRIBUTING.md`, `SECURITY.md`, `LICENSE`, `THIRD_PARTY_LICENSES.md`: keep in step when libraries change.

## 2. The project in one page

- **Product:** Readie opens PDFs, Word files, HTML, Markdown, text and web links. It keeps the original
  layout, lets you select text exactly, highlight/underline/strike/draw, write notes beside the page,
  define words (WordNet, served by the site), and export notes or the marked-up document as PDF,
  Word, or a file for Google Docs.
- **Privacy:** documents, notes and marks stay on the device. The only server code is the Cloudflare
  Worker that fetches a web link on the user's behalf and keeps nothing. No accounts, analytics or trackers.
- **Places:**
  - Repo: `wmutesa/readie-the-reader` (was `prime-reader`; GitHub forwards old links).
  - Reader web app: Worker `readie` → https://readie.engineering-willy-mutesa.workers.dev (from `wrangler.jsonc`).
  - Website: the home page at the root of the `readie` Worker (https://readie.engineering-willy-mutesa.workers.dev/); the web app at `/app/`. The old `readie-site` Worker was deleted on 2026-11-08.
  - Desktop apps: Tauri 2 in `apps/desktop`, bundle id `app.readie.desktop` (never change it), built by `.github/workflows/desktop.yml`.
- **Layout:** `apps/reader` (web app), `apps/desktop` (Tauri shell), `packages/tool-reader` (the reader),
  `packages/pdf`, `packages/storage` (IndexedDB, versioned), `packages/desktop` (the only Tauri wrapper),
  `packages/core`, `packages/design`, `worker/` (link fetcher), `site/` (static website), `e2e/` (browser tests), `scripts/`.
- **Palette and look:** yellow, black and white lead; light green assists. Yellow "r." logo everywhere
  (site, favicon, app icons). Every control is fully rounded. Colors come from tokens, not repeated hex values.

## 3. Decisions already made (do not reopen without the owner)

- Readie is free for now. No payments, accounts or sign-in in this phase.
- The Mac app stays unsigned and un-notarized ("Open Anyway"). Notarization needs a paid Apple account: not decided.
- Desktop downloads come first on the site, then the card "Add to Home Screen or Dock".
- The notes folder is desktop-only. One combined file per format (PDF and/or Word), updated 2 s after
  each change. The first-run tour asks for it in the desktop app, and it can be changed any time from ⋯ → Notes folder.
- Learning/AI features, cloud connectors (Drive, OneDrive) and accounts are not built yet.
- Website links: underline with a highlighter stroke on hover and focus, a ↗ on links that open a new tab,
  a 3 px focus ring.
- The Worker's name is the source of truth for every address. `npm run check:hosts` fails on any
  other workers.dev address.
- Saved-data names are `readie` (IndexedDB database, preference keys `readie:*`). Renaming them
  dropped existing local documents; that was accepted.

## 4. The loop (with checkpoints)

For every feature, fix, release or docs task:

1. **Plan (checkpoint A).** Say in 3–6 short lines what you will change, which files, and what "done"
   looks like. Name any reading you chose for an unclear request. If something only the owner can
   answer (a product choice, a price, a name), ask one clear question. Then stop and wait.
2. **Build one small step.** Smallest change that works. Do not bundle unrelated fixes; list them as
   follow-ups instead.
3. **Check.** Run what applies and report the real output:
   - `npm run check` (lint, typecheck, unit tests, `check:hosts`)
   - `npm run release:check` (production file allowlist, sizes)
   - `PW_CHROMIUM=$(ls -d /opt/pw-browsers/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell | head -1) npm run e2e` (browser tests; use `-g "text"` for one test)
   - For a desktop change, the desktop build on GitHub (`desktop.yml`, without publish) is the only compile check on macOS and Windows.
   If a check fails, fix it or say so plainly. Never skip or weaken a test to get green.
4. **Update the docs in the same change:** `CHANGELOG.md` (Unreleased), a dated line in `docs/DEVELOPMENT.md`,
   `docs/ARCHITECTURE.md` or `docs/LIMITS.md` if they changed, then
   `PW_CHROMIUM=... npm run docs:pdf` to regenerate `docs/pdf/*.pdf`.
5. **Show (checkpoint B).** Report: what changed (files), test results (counts and failures), what is still
   untested (for example: runtime on a real Mac or PC), and the decision you need from the owner.
   Attach a screenshot when the change is visual and you can take one. Then stop.
6. **Commit and push only after approval.** Use `main` unless told otherwise. Commit message: a short title, a
   body of what and why, then the attribution lines. Push with `git pull --rebase origin main` first.
   If a push is rejected by the branch ruleset, the owner has bypass; say so and push.
7. **Next step.** Propose the next item from `docs/DEVELOPMENT.md` and wait for approval (checkpoint A again).

Do not chain several steps without a checkpoint. If the owner says "go on" for a named step, do only that step.

## 5. Asking well

- Ask only what changes the work. Offer a recommended option first, with a short reason.
- Give the reason for a question in one line, and say what each answer leads to.
- When a request is ambiguous, name the most likely reading, act on it, and say which reading you took.

## 6. Lessons from building it (avoid repeating them)

- **Addresses:** after any Cloudflare rename, run `npm run check:hosts`; it lists every old link. Check the
  real worker names with the Cloudflare MCP tool (`workers_list`), not from memory.
- **Shared hooks:** a hook that saves on a timer must mount once. Lift it to the parent that
  owns the view, not a child that remounts per document. Theme lives in `theme.ts` for this reason.
- **Preference state:** `usePref` does not sync between components. Read a value in one place and pass it down.
- **Versions:** a desktop release changes `apps/desktop/src-tauri/tauri.conf.json`, `Cargo.toml` and root
  `package.json`, and the number shown on the site (`data-desktop-version` in `site/index.html`). `npm run release:check`
  fails if the site differs from the desktop app. The download buttons themselves always fetch the latest release.
- **Overlays:** the tour is `z-index 100`; dialogs opened from it must sit above (the folder dialog uses 120).
- **Keyboard:** when a control disappears (folding, closing), move focus to the control that replaces it.
- **Shell:** `pkill -f` with a pattern that appears in the command kills the shell (exit 144). Use `pgrep`
  and kill the PID, or run the step separately. A `rm` with shell variables can be blocked; use literal paths.
- **GitHub MCP:** the session may allow only the old repo name (`prime-reader`). Use whichever name the
  error lists as allowed; it is the same repository. Dependabot PRs can land while you work: fetch and rebase before pushing.
- **Desktop:** the notes folder works through Tauri's dialog and fs plugins, granted in
  `apps/desktop/src-tauri/capabilities/default.json`. The Rust code compiles on GitHub; runtime writing into a
  folder is still untested on a real Mac or PC.
- **Worker header:** the link fetcher accepts only `X-Readie: 1`. Copies of the app from before the rename
  cannot open links until they reload the new version.
- **Internal names:** all internal names are `readie` now (`@readie/*`, `ReadieSchema`, `READIE_MIGRATIONS`).
  The licence and the News post keep "formerly PRIME Reader" as history.
- **Browser tests:** the desktop-only parts (folder dialog, desktop tour step) cannot run in the browser
  test. Cover them with unit tests of the pure logic and tell the owner what is untested.

## 7. Backlog and ideas (from the owner's notes; confirm before building)

- Runtime checks on macOS and Windows for the notes folder and the desktop tour step.
- Website: Safari "keep visiting" warning (see `docs/DEVELOPMENT.md`, B7).
- Accounts, sync and cloud connectors (Drive, OneDrive): report written earlier; needs rule changes first.
- Monetization and paid plans: undecided.
- Notarization for the Mac app: needs an Apple Developer account.
- Rename `@readie/*` packages to `@readie/*` (code-only, one approved step).
- Keep `docs/DEVELOPMENT.md` as the place for anything not yet built.
