// The website shows the desktop app's version next to its download buttons. The buttons always fetch
// the newest release, so only the number on the page can go stale. This check fails the release when
// the number on the site is not the version the desktop app is built as.
// Run with: npm run check:versions
import { readFileSync } from "node:fs";

const desktop = JSON.parse(readFileSync("apps/desktop/src-tauri/tauri.conf.json", "utf8")).version;
const site = readFileSync("site/index.html", "utf8");
const shown = site.match(/data-desktop-version>([^<]+)</)?.[1];

if (!shown) {
  console.error('site/index.html has no <strong data-desktop-version> next to the download buttons.');
  process.exit(1);
}
if (shown !== desktop) {
  console.error(`site/index.html shows desktop version ${shown}, but the desktop app is ${desktop}. Update data-desktop-version.`);
  process.exit(1);
}
console.log(`versions: site shows desktop ${desktop}`);
