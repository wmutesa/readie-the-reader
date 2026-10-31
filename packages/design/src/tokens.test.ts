import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Reads the token values straight out of docs/DESIGN.md and checks tokens.css has the same.
const designDoc = readFileSync(new URL("../../../docs/DESIGN.md", import.meta.url), "utf8");
const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");

const normalize = (value: string) => value.toLowerCase().replace(/\s+/g, "").replace(/0\.10\b/, "0.1");

function cssBlock(selector: string): Map<string, string> {
  const start = css.indexOf(`${selector} {`);
  const body = css.slice(start, css.indexOf("}", start));
  const vars = new Map<string, string>();
  for (const [, name, value] of body.matchAll(/--wr-([\w-]+):\s*([^;]+);/g)) {
    vars.set(name!, normalize(value!));
  }
  return vars;
}

const light = cssBlock(":root");
const dark = cssBlock(':root[data-theme="dark"]');

function row(label: string): string[] {
  const line = designDoc.split("\n").find((l) => l.startsWith(`| ${label} |`));
  if (!line) throw new Error(`DESIGN.md has no token row "${label}"`);
  return [...line.split("|")[2]!.matchAll(/`([^`]+)`/g)].map((m) => normalize(m[1]!));
}

describe("tokens.css matches docs/DESIGN.md", () => {
  it.each([
    ["bg / desk", "desk"],
    ["lane", "lane"],
    ["paper", "paper"],
    ["ink / text", "ink"],
    ["muted", "muted"],
    ["faint", "faint"],
    ["line", "line"],
    ["card", "card"],
    ["grammar", "grammar"],
    ["spelling", "spelling"],
    ["clarity / success", "clarity"],
    ["citation / warning", "citation"],
    ["danger", "danger"],
  ])("light %s", (label, token) => {
    expect(light.get(token)).toBe(row(label)[0]);
  });

  it("highlights", () => {
    expect([1, 2, 3, 4].map((n) => light.get(`highlight-${n}`))).toEqual(row("highlights"));
  });

  it("dark mode", () => {
    const line = designDoc.split("\n").find((l) => l.startsWith("Dark mode:"))!;
    const next = designDoc.split("\n")[designDoc.split("\n").indexOf(line) + 1]!;
    const pairs = [...`${line} ${next}`.matchAll(/(\w+) `([^`]+)`/g)];
    expect(pairs.length).toBe(6);
    for (const [, name, value] of pairs) {
      const token = name === "text" ? "ink" : name!;
      expect(dark.get(token), name).toBe(normalize(value!));
    }
  });

  it("tool colors", () => {
    const line = designDoc.split("\n").find((l) => l.startsWith("Tool colors"))!;
    const next = designDoc.split("\n")[designDoc.split("\n").indexOf(line) + 1]!;
    const pairs = [...`${line} ${next}`.matchAll(/(Writer|Board|Reader|Journal|Teach) `([^`]+)`/g)];
    expect(pairs.length).toBe(5);
    for (const [, tool, value] of pairs) {
      expect(light.get(`tool-${tool!.toLowerCase()}`)).toBe(normalize(value!));
    }
  });

  it("journal moods", () => {
    const pairs = [...designDoc.matchAll(/(none|calm|happy|focused|tired|low) `(#\w+)\/(#\w+)\/(#\w+)`/g)];
    expect(pairs.length).toBe(6);
    for (const [, mood, accent, tint, page] of pairs) {
      expect(light.get(`mood-${mood}-accent`)).toBe(normalize(accent!));
      expect(light.get(`mood-${mood}-tint`)).toBe(normalize(tint!));
      expect(light.get(`mood-${mood}-page`)).toBe(normalize(page!));
    }
  });
});
