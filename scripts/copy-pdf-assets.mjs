// Copies the data files PDF.js loads on demand into the reader's public folder, so the app serves them
// itself (never a CDN): standard fonts (for PDFs that use Times, Helvetica… without embedding them, like
// the documents Readie converts), character maps (Chinese, Japanese, Korean text), colour profiles, and
// the WebAssembly image decoders (JPEG 2000 and JBIG2, common in scanned PDFs).
// Run: node scripts/copy-pdf-assets.mjs apps/reader/public/pdfjs   (predev / prebuild do this)
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const root = path.dirname(require.resolve("pdfjs-dist/package.json"));
const out = path.resolve(process.argv[2] ?? "apps/reader/public/pdfjs");
// quickjs-eval runs JavaScript embedded in PDFs: Readie never does that, so it is not copied.
const skip = (name) => name.startsWith("quickjs");

let files = 0;
for (const dir of ["standard_fonts", "cmaps", "iccs", "wasm"]) {
  const from = path.join(root, dir);
  const to = path.join(out, dir);
  fs.mkdirSync(to, { recursive: true });
  for (const name of fs.readdirSync(from)) {
    if (skip(name)) continue;
    const src = path.join(from, name);
    const dest = path.join(to, name);
    if (fs.existsSync(dest) && fs.statSync(dest).size === fs.statSync(src).size) continue;
    fs.copyFileSync(src, dest);
    files++;
  }
}
console.log(`pdfjs assets: ${files} files copied to ${path.relative(process.cwd(), out) || "."}`);
