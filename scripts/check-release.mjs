// Checks what is about to be deployed, after `npm run build`: only production files, nothing from
// development, and within Cloudflare's limits. Run with `npm run release:check` (CI runs it too).
//
// Production (deployed):  apps/reader/dist (+ worker/) → the reader · site/ → the website ·
//                         desktop installers built from apps/desktop on a release tag.
// Development only:       tests/, e2e/, docs/, scripts/, .github/, source maps, the dev server's
//                         /__fixtures and local link fetching (vite.config.ts, apply: "serve").
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const MAX_FILE = 25 * 1024 * 1024; // Cloudflare: 25 MiB per static file
const MAX_FILES = 20000; // Cloudflare free plan: files per deployment
const problems = [];

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

function checkBundle(name, dir, { allowed, mustHave }) {
  if (!fs.existsSync(dir)) {
    problems.push(`${name}: ${path.relative(root, dir)} is missing (run npm run build first)`);
    return;
  }
  const files = walk(dir);
  let bytes = 0;
  for (const file of files) {
    const rel = path.relative(dir, file).split(path.sep).join("/");
    const size = fs.statSync(file).size;
    bytes += size;
    if (size > MAX_FILE) problems.push(`${name}: ${rel} is over 25 MiB`);
    if (rel.endsWith(".map")) problems.push(`${name}: source map ${rel} would be published`);
    if (!allowed.test(rel)) problems.push(`${name}: ${rel} is not a production file`);
    if (/\.(html|js|mjs|css)$/.test(rel)) {
      const text = fs.readFileSync(file, "utf8");
      if (text.includes("/__fixtures/")) problems.push(`${name}: ${rel} refers to test fixtures`);
      if (/https?:\/\/(localhost|127\.0\.0\.1)[:/]/.test(text) && !rel.includes("pdf.worker")) problems.push(`${name}: ${rel} refers to localhost`);
    }
  }
  if (files.length > MAX_FILES) problems.push(`${name}: ${files.length} files (limit ${MAX_FILES})`);
  for (const must of mustHave) if (!fs.existsSync(path.join(dir, must))) problems.push(`${name}: ${must} is missing`);
  const headers = path.join(dir, "_headers");
  if (fs.existsSync(headers) && !/Content-Security-Policy:/.test(fs.readFileSync(headers, "utf8"))) problems.push(`${name}: _headers has no Content-Security-Policy`);
  console.log(`${name}: ${files.length} files, ${(bytes / 1024 / 1024).toFixed(1)} MB`);
}

checkBundle("reader", path.join(root, "apps/reader/dist"), {
  allowed: /^(index\.html|_headers|manifest\.webmanifest|(apple-touch-icon-r|favicon-r-32|favicon-r-192|icon-r-192|icon-r-512|icon-r-maskable-512)\.png|favicon(-r)?\.ico|favicon-r\.svg|icon-r\.svg|assets\/[\w.-]+\.(js|mjs|css|woff2?|wasm|png|svg)|dict\/[\w.-]+\.json|pdfjs\/(standard_fonts|cmaps|iccs|wasm)\/[\w.-]+|sample\/[\w.-]+\.pdf|intro\/[\w.-]+\.(mp4|webp))$/,
  mustHave: ["index.html", "_headers", "manifest.webmanifest"],
});
checkBundle("website", path.join(root, "site"), {
  allowed: /^(index\.html|404\.html|app\.html|_headers|site\.webmanifest|wordmark\.svg|icon-r\.svg|favicon(-r)?\.ico|favicon-r\.svg|(apple-touch-icon-r|favicon-r-32|favicon-r-192|icon-r-192|icon-r-512|icon-r-maskable-512)\.png)$/,
  mustHave: ["index.html", "404.html", "_headers"],
});

// macOS and Windows ignore letter case in file names: two files that differ only by case (App.tsx and
// app.ts) build on Linux but break the desktop builds.
const seen = new Map();
for (const file of execSync("git ls-files", { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean)) {
  const key = file.toLowerCase();
  if (seen.has(key)) problems.push(`files differ only by letter case: ${seen.get(key)} and ${file}`);
  else seen.set(key, file);
}

if (problems.length) {
  console.error(`\nNot ready for production:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log("Ready for production.");
