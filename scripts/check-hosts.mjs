// Keeps every Cloudflare address in the repo in step with the worker names in the wrangler
// configs. Rename a worker (in wrangler.jsonc or wrangler.site.jsonc) and this check fails until
// the links on the site, in the README, the wiki, the docs, the desktop build and the tests match.
// Run with: npm run check:hosts
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const ACCOUNT_SUBDOMAIN = "engineering-willy-mutesa"; // Cloudflare account subdomain (workers.dev)
const SKIP = /\.(pdf|png|jpe?g|webp|ico|icns|woff2?|ttf|otf|sqlite|zip)$|package-lock\.json$/i;

function workerName(file) {
  const text = readFileSync(file, "utf8");
  const match = text.match(/^\s*"name":\s*"([^"]+)"/m);
  if (!match) throw new Error(`${file}: no "name" found`);
  return match[1];
}

const readerHost = `${workerName("wrangler.jsonc")}.${ACCOUNT_SUBDOMAIN}.workers.dev`;
const siteHost = `${workerName("wrangler.site.jsonc")}.${ACCOUNT_SUBDOMAIN}.workers.dev`;
const allowed = new Set([readerHost, siteHost]);

const pattern = new RegExp(`([a-z0-9-]+)\\.${ACCOUNT_SUBDOMAIN}\\.workers\\.dev`, "g");
const files = execFileSync("git", ["ls-files"], { encoding: "utf8" }).split("\n").filter(Boolean);

const problems = [];
let found = 0;
for (const file of files) {
  if (SKIP.test(file)) continue;
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    continue;
  }
  for (const match of text.matchAll(pattern)) {
    found += 1;
    const host = match[0];
    if (!allowed.has(host)) {
      const line = text.slice(0, match.index).split("\n").length;
      problems.push(`${file}:${line}  ${host}`);
    }
  }
}

if (problems.length) {
  console.error(`Old or unknown Cloudflare address(es). Expected only ${[...allowed].join(" or ")}:`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log(`hosts: ${found} links use ${[...allowed].join(", ")}`);
