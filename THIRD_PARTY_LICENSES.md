# Third-party licenses

Every library and font bundled in Readie, with its license. Check this list before each release.

| Component | Version | License | Used by |
|---|---|---|---|
| PDF.js (pdfjs-dist) | 6.4.299 | Apache-2.0 | `@readie/pdf` (the only package that imports it) |
| Dexie | 4.4.7 | Apache-2.0 | `@readie/storage` |
| fake-indexeddb | 6.2.7 | Apache-2.0 | Temporary tab-local library when browser IndexedDB is unavailable |
| Inter (@fontsource/inter) | 5.3.0 | SIL OFL 1.1 | `@readie/design` |
| Source Serif 4 (@fontsource/source-serif-4) | 5.3.1 | SIL OFL 1.1 | `@readie/design` |
| Arimo (@fontsource/arimo) | 5.3.0 | SIL OFL 1.1 | `@readie/tool-reader` (text layer; same letter widths as Arial and Helvetica) |
| Tinos (@fontsource/tinos) | 5.3.0 | SIL OFL 1.1 | `@readie/tool-reader` (text layer; same letter widths as Times New Roman) |
| Cousine (@fontsource/cousine) | 5.3.0 | SIL OFL 1.1 | `@readie/tool-reader` (text layer; same letter widths as Courier New) |
| WordNet 3.1 (wordnet-db) | 3.1.14 | WordNet License (Princeton, permissive; notice below) | dictionary data built by `scripts/build-dictionary.mjs`, served from `/dict/` |
| Lucide (lucide-react) | 1.66.0 | ISC | `@readie/tool-reader` (toolbar and panel icons) |
| PDF.js data files (copied by `scripts/copy-pdf-assets.mjs`, served from `/pdfjs/`): standard fonts (Foxit, Liberation Sans), Adobe CMaps, a colour profile, and the OpenJPEG, JBIG2 and qcms WebAssembly decoders | 6.4.299 | Apache-2.0 (PDF.js); each part's own licence ships next to it (`LICENSE_*` files: Liberation SIL OFL 1.1, OpenJPEG BSD-2-Clause, qcms MIT, and others) | `@readie/pdf`, loaded only when a document needs them |
| Tauri plugins and API (`@tauri-apps/plugin-dialog` 2.8.4, `@tauri-apps/plugin-fs` 2.7.1, `@tauri-apps/api` 2.12.4; Rust `tauri-plugin-dialog`, `tauri-plugin-fs`) | 2.x | MIT OR Apache-2.0 | `@readie/desktop` (desktop app only: folder picker and writing the notes folder) |
| pdf-lib | 1.17.1 | MIT | `@readie/tool-reader` (makes PDFs from other documents; draws annotations into downloaded PDFs) |
| mammoth | 1.13.0 | BSD-2-Clause | `@readie/tool-reader` (reads Word .docx), loaded only when a .docx is opened |
| mammoth's bundled libraries: JSZip (used under MIT), @xmldom/xmldom, underscore, xmlbuilder, base64-js (MIT); lop, dingbat-to-unicode (BSD-2-Clause) | see package-lock.json | MIT / BSD-2-Clause | inside mammoth |
| docx | 9.15.1 | MIT | `@readie/tool-reader` (writes notes as Word .docx), loaded only when you download notes as Word or for Google Docs |
| docx's bundled libraries: JSZip (used under MIT), hash.js, nanoid, xml, xml-js | see package-lock.json | MIT | inside docx |
| JSZip | 3.10.2 | MIT | `@readie/tool-reader` (portable library ZIP), loaded only during ZIP export |
| DejaVu fonts (subsets embedded in `apps/reader/public/sample/welcome.pdf`, the sample paper) | 2.37 | Bitstream Vera / DejaVu license (free, embedding allowed) | the sample paper only |
| IM Fell English (letter outlines of "R" and "Readie", by Igino Marini) | 5.3.0 (@fontsource) | SIL OFL 1.1 | the Readie logo and wordmark (`site/icon-r.svg`, `site/wordmark.svg`, app icons); only the outlines are used, no font file is shipped |
| React, React DOM, React Router | see package.json | MIT | apps and packages |
| marked | 18.1.2 | MIT | `scripts/build-docs.mjs` (docs to PDF), development only, not shipped |
| Vite, Vitest, Playwright, TypeScript, ESLint | see package.json | MIT / Apache-2.0 | development only, not shipped |

PDF.js license text: https://github.com/mozilla/pdf.js/blob/master/LICENSE

## WordNet notice

The Define card uses definitions from WordNet. Its license asks that this notice appear on all copies:

```
WordNet Release 3.0

This software and database is being provided to you, the LICENSEE, by  
Princeton University under the following license.  By obtaining, using  
and/or copying this software and database, you agree that you have  
read, understood, and will comply with these terms and conditions.:  
  
Permission to use, copy, modify and distribute this software and  
database and its documentation for any purpose and without fee or  
royalty is hereby granted, provided that you agree to comply with  
the following copyright notice and statements, including the disclaimer,  
and that the same appear on ALL copies of the software, database and  
documentation, including modifications that you make for internal  
use or for distribution.  
  
WordNet 3.0 Copyright 2006 by Princeton University.  All rights reserved.  
  
THIS SOFTWARE AND DATABASE IS PROVIDED "AS IS" AND PRINCETON  
UNIVERSITY MAKES NO REPRESENTATIONS OR WARRANTIES, EXPRESS OR  
IMPLIED.  BY WAY OF EXAMPLE, BUT NOT LIMITATION, PRINCETON  
UNIVERSITY MAKES NO REPRESENTATIONS OR WARRANTIES OF MERCHANT-  
ABILITY OR FITNESS FOR ANY PARTICULAR PURPOSE OR THAT THE USE  
OF THE LICENSED SOFTWARE, DATABASE OR DOCUMENTATION WILL NOT  
INFRINGE ANY THIRD PARTY PATENTS, COPYRIGHTS, TRADEMARKS OR  
OTHER RIGHTS.  
  
The name of Princeton University or Princeton may not be used in  
advertising or publicity pertaining to distribution of the software  
and/or database.  Title to copyright in this software, database and  
any associated documentation shall at all times remain with  
Princeton University and LICENSEE agrees to preserve same.
```
