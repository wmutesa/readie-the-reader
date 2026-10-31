# Third-party licenses

Every library and font bundled in PRIME Reader, with its license. Check this list before each release.

| Component | Version | License | Used by |
|---|---|---|---|
| PDF.js (pdfjs-dist) | 5.4.394 | Apache-2.0 | `@prime/pdf` (the only package that imports it) |
| Dexie | 4.4.7 | Apache-2.0 | `@prime/storage` |
| Inter (@fontsource/inter) | 5.3.0 | SIL OFL 1.1 | `@prime/design` |
| Source Serif 4 (@fontsource/source-serif-4) | 5.3.1 | SIL OFL 1.1 | `@prime/design` |
| React, React DOM, React Router | see package.json | MIT | apps and packages |
| Vite, Vitest, Playwright, TypeScript, ESLint | see package.json | MIT / Apache-2.0 | development only, not shipped |

PDF.js license text: https://github.com/mozilla/pdf.js/blob/master/LICENSE
