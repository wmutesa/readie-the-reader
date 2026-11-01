// Builds the Reader's offline dictionary from WordNet (Princeton, see THIRD_PARTY_LICENSES.md).
// Output: one small JSON file per first two letters, served by the app itself (never a third-party site):
//   <out>/ab.json = { "abacus": [["n", "a tray of beads..."], ...], ... }
// shardOf() must match the one in packages/tool-reader/src/dictionary.ts.
// Run: node scripts/build-dictionary.mjs apps/reader/public/dict
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const VERSION = "wordnet-3.1-v2"; // change to force a rebuild
const SENSES_PER_POS = 4;
const POS = { noun: "n", verb: "v", adj: "a", adv: "r" };

const out = path.resolve(process.argv[2] ?? "apps/reader/public/dict");
const metaFile = path.join(out, "meta.json");
if (fs.existsSync(metaFile) && JSON.parse(fs.readFileSync(metaFile, "utf8")).version === VERSION) {
  console.log(`dictionary: up to date in ${path.relative(process.cwd(), out)}`);
  process.exit(0);
}

const dict = require("wordnet-db").path;
const lines = (file) => fs.readFileSync(path.join(dict, file), "utf8").split("\n").filter((l) => l && !l.startsWith(" "));

/** Which file a word lives in: its first two letters ("fr" for friction), "f_" for "f-number", "_" otherwise. */
const shardOf = (word) => (/^[a-z]{2}/.test(word) ? word.slice(0, 2) : /^[a-z]/.test(word) ? `${word[0]}_` : "_");

// The definition part of a gloss, without its example sentences.
const definition = (gloss) => gloss.split(/;\s*"/)[0].replace(/\s+/g, " ").trim();

const shards = {};
let words = 0;
for (const [name, code] of Object.entries(POS)) {
  const glossAt = new Map();
  for (const line of lines(`data.${name}`)) {
    const bar = line.indexOf(" | ");
    if (bar > 0) glossAt.set(line.slice(0, 8), definition(line.slice(bar + 3)));
  }
  for (const line of lines(`index.${name}`)) {
    const t = line.trim().split(/\s+/);
    const lemma = t[0].replace(/_/g, " ");
    const synsets = Number(t[2]);
    const pointers = Number(t[3]);
    const offsets = t.slice(4 + pointers + 2, 4 + pointers + 2 + synsets);
    const letter = shardOf(lemma);
    const shard = (shards[letter] ??= Object.create(null));
    const senses = (shard[lemma] ??= []);
    if (senses.length === 0) words++;
    for (const offset of offsets.slice(0, SENSES_PER_POS)) {
      const gloss = glossAt.get(offset);
      if (gloss) senses.push([code, gloss]);
    }
  }
}

fs.mkdirSync(out, { recursive: true });
let bytes = 0;
for (const [letter, shard] of Object.entries(shards)) {
  const json = JSON.stringify(shard);
  bytes += json.length;
  fs.writeFileSync(path.join(out, `${letter}.json`), json);
}
fs.writeFileSync(metaFile, JSON.stringify({ version: VERSION, source: "WordNet 3.1, Princeton University", words }));
console.log(`dictionary: ${words} words, ${(bytes / 1e6).toFixed(1)} MB in ${Object.keys(shards).length} files`);
