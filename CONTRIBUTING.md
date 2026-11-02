# Contributing to Readie

Thanks for helping make Readie better. Readie is a private, local-first reader: documents, notes and
marks never leave the user's device. Every change keeps it that way.

## Ways to help
- **Report a bug** or **suggest an idea**: open an issue with the templates (Issues → New issue).
- **Ask a question**: open an issue with the "Question" label, or start a Discussion if they are on.
- **Improve the docs or the wiki**: wiki pages live in [`docs/wiki/`](docs/wiki) and are published to
  the GitHub wiki automatically; edit them with a pull request.
- **Write code**: pick an issue labelled `good first issue` or `help wanted`, or open one first for
  anything big so we can agree on the approach.

Security problems: please do **not** open a public issue. See [SECURITY.md](SECURITY.md).

## Set up
1. Node 24 (`.nvmrc`), then `npm install`.
2. `npm run dev` → the reader at http://localhost:5175 · `npm run dev:site` → the website at
   http://localhost:5179.
3. Browser tests: `npx playwright install chromium` once, then `npm run e2e`.

## Before you open a pull request
1. Work on a branch (fork the repository if you do not have write access).
2. Keep changes small and focused; one topic per pull request.
3. Run `npm run check` (lint + typecheck + unit tests); for anything visible also `npm run e2e`.
4. Update the living documents in `docs/` in the same commit (`DEVELOPMENT.md`, and `LIMITS.md` /
   `ARCHITECTURE.md` when they are affected), then run `npm run docs:pdf`.
5. Add a line to `CHANGELOG.md` for anything a user would notice.
6. Fill in the pull request template. CI must be green before merging (squash merge).

## Rules of the codebase
- **Local-first.** Never send documents, notes or marks to a server. The only server code is
  `worker/` (static files and `/api/fetch` for web links). No analytics, trackers or outside services.
- **Wrapped libraries.** PDF.js only in `packages/pdf`, Dexie only in `packages/storage`.
- **Storage.** Append a new version to `READIE_MIGRATIONS`; never edit a shipped one.
- **Security headers.** Keep the CSP strict (no inline scripts in the reader, no eval).
- **Small bundle.** Heavy libraries load lazily (`await import(...)`).
- **Design.** Black and white with light highlighter accents; rounded (pill) controls; real buttons,
  labels on icon buttons, keyboard reachable, visible focus.
- **Style.** TypeScript strict, React function components, comments that explain *why* in plain words.

## Commit messages
A short summary line in the imperative ("Fix highlight seams on long lines"), a blank line, then what
changed and why. Reference issues with `#123`.

## Licence of contributions
Readie is proprietary (see [LICENSE](LICENSE)). By opening a pull request or submitting anything else
you confirm you have the right to, and you grant the owner the rights described in LICENSE section 3
(use, change and distribute your contribution as part of Readie). Fork the repository only to prepare a
pull request, and delete the fork afterwards.

## Code of conduct
Everyone taking part agrees to the [Code of Conduct](CODE_OF_CONDUCT.md).
