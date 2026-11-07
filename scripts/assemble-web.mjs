// After the web app is built: copy the home page (site/) to the root of the built site, next to the app
// (which is at /app/). The home page's own files use the same security headers as the app.
import { copyFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const site = path.join(root, "site");
const dist = path.join(root, "apps/reader/dist");

for (const name of readdirSync(site)) {
  if (statSync(path.join(site, name)).isFile()) copyFileSync(path.join(site, name), path.join(dist, name));
}
console.log(`assembled: home page copied into ${path.relative(root, dist)}`);
