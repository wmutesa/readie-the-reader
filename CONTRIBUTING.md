# Contributing

1. Node 24 (`.nvmrc`), then `npm install` and `npm run dev` (http://localhost:5175).
2. Make small changes. Before committing: `npm run check` and, for UI changes, `npm run e2e`.
3. Update the living documents in `docs/` in the same commit and run `npm run docs:pdf` (see `CLAUDE.md`).
4. Add a line to `CHANGELOG.md` for anything a user would notice.
5. Pull requests run CI (lint, typecheck, unit, build, browser tests, audit). Keep it green.

Code style: TypeScript strict, React function components, comments that explain *why* in plain words,
no third-party services, heavy libraries loaded lazily.
