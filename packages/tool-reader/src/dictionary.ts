// Offline dictionary (WordNet). The data is built by scripts/build-dictionary.mjs and served by the
// app itself from /dict/, one small file per first two letters, so a lookup never leaves your site.

export type PartOfSpeech = "noun" | "verb" | "adjective" | "adverb";

export interface Sense {
  pos: PartOfSpeech;
  gloss: string;
}

export interface Definition {
  /** The dictionary form that was found ("run" for "running"). */
  word: string;
  senses: Sense[];
}

type Shard = Record<string, [string, string][]>;
export type ShardLoader = (shard: string) => Promise<Shard | null>;

const POS_NAMES: Record<string, PartOfSpeech> = { n: "noun", v: "verb", a: "adjective", r: "adverb" };

/** Which file a word lives in. Must match shardOf() in scripts/build-dictionary.mjs. */
export function shardOf(word: string): string {
  return /^[a-z]{2}/.test(word) ? word.slice(0, 2) : /^[a-z]/.test(word) ? `${word[0]}_` : "_";
}

/**
 * Turns a selection into a lookup key: lower case, no surrounding punctuation, single spaces, and
 * words that the PDF split across a line with a hyphen ("fric-\ntion") joined again.
 */
export function normalizeTerm(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[‘’]/g, "'")
    .replace(/(\p{L})-\s+(\p{L})/gu, "$1$2")
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")
    .replace(/\s+/g, " ")
    .toLowerCase()
    .slice(0, 60);
}

// Regular English endings (WordNet's "morphy" rules), tried when the exact form is not listed.
const ENDINGS: [string, string][] = [
  ["ies", "y"], ["ches", "ch"], ["shes", "sh"], ["sses", "ss"], ["xes", "x"], ["zes", "z"], ["ses", "s"],
  ["men", "man"], ["es", "e"], ["es", ""], ["s", ""],
  ["ied", "y"], ["ed", "e"], ["ed", ""], ["ing", "e"], ["ing", ""],
  ["est", "e"], ["est", ""], ["er", "e"], ["er", ""],
];

/** The forms to try, best first: the word itself, then the word with a regular ending removed. */
export function candidates(term: string): string[] {
  const forms = [term];
  const base = term.replace(/'s$|s'$/, (ending) => ending === "'s" ? "" : "s");
  if (base !== term) forms.push(...candidates(base));
  if (term.includes(" ")) return forms;
  for (const [ending, replacement] of ENDINGS) {
    if (term.length > ending.length + 1 && term.endsWith(ending)) {
      const stem = term.slice(0, -ending.length);
      forms.push(stem + replacement);
      // "running" → "runn" → "run"
      if (replacement === "" && /([b-df-hj-np-tv-z])\1$/.test(stem)) forms.push(stem.slice(0, -1));
    }
  }
  return [...new Set(forms)];
}

export function createDictionary(load: ShardLoader) {
  const shards = new Map<string, Promise<Shard | null>>();
  const shard = (name: string) => {
    let promise = shards.get(name);
    if (!promise) {
      promise = Promise.resolve().then(() => load(name)).then((result) => {
        if (!result) shards.delete(name);
        return result;
      }).catch(() => {
        shards.delete(name);
        return null;
      });
      shards.set(name, promise);
    }
    return promise;
  };

  return {
    /** The definition of a word or short phrase, or null when it is not in the dictionary. */
    async define(text: string): Promise<Definition | null> {
      const term = normalizeTerm(text);
      if (!term) return null;
      for (const form of candidates(term)) {
        const entries = (await shard(shardOf(form)))?.[form];
        if (entries && entries.length > 0) {
          return { word: form, senses: entries.map(([pos, gloss]) => ({ pos: POS_NAMES[pos] ?? "noun", gloss })) };
        }
      }
      return null;
    },
  };
}

/** The app's dictionary, reading /dict/<shard>.json from the same site. */
export const dictionary = createDictionary(async (name) => {
  const response = await fetch(new URL(`/dict/${name}.json`, document.baseURI));
  return response.ok ? ((await response.json()) as Shard) : null;
});
