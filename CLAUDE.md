# Readie — instructions for Claude Code (and any contributor)

Readie is a private, local-first reader for PDFs, Word files and web pages (Vite + React +
TypeScript, npm workspaces, deployed on Cloudflare Workers). Read `docs/ARCHITECTURE.md` first.

## Keep the three documents current (every session, every change)
These are living documents. In the **same commit** as any change:
1. `docs/DEVELOPMENT.md` — tick or add tasks, update blockers, add a dated line to the update log.
2. `docs/LIMITS.md` — update if speed, sizes, formats, browsers or hosting limits change (re-measure
   the numbers you touch; the method is in §1).
3. `docs/ARCHITECTURE.md` — update if structure, data model (storage versions), security, build/deploy
   or platform plans change.
4. Run `npm run docs:pdf` and commit the regenerated `docs/pdf/*.pdf`.
   In the Claude Code cloud sandbox: `PW_CHROMIUM=$(ls -d /opt/pw-browsers/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell | head -1) npm run docs:pdf`.
Also keep `README.md` (user-facing summary) and `CHANGELOG.md` in step.

## Rules
- Local-first: never send documents, notes or marks to any server. The only server code is
  `worker/` (static files + `/api/fetch`). No analytics, trackers or third-party services.
- Wrap libraries: PDF.js only in `packages/pdf`, Dexie only in `packages/storage`.
- Storage: append a new version to `READIE_MIGRATIONS`; never edit a shipped one.
- Security headers live in `apps/reader/public/_headers` and `site/_headers`; keep the CSP strict
  (no inline scripts, no eval). Test new features under it (`wrangler dev` serves the real headers).
- Heavy libraries load lazily (`await import(...)`); keep the main bundle small (see LIMITS §1).
- Pure black-and-white UI; light highlighter colors only for small accents. Rounded (pill) controls.
- When a change is done and checks pass, commit and push to `main` (that deploys the reader); end
  commit messages with the attribution lines the session asks for.

## Commands
`npm run dev` · `npm run dev:site` · `npm run check` (lint + typecheck + unit) · `npm run e2e` ·
`npm run build` · `npm run release:check` · `npm run docs:pdf` · desktop apps: tag `desktop-vX.Y.Z`
