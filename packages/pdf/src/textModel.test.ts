import { describe, expect, it } from "vitest";
import { buildPageText, lineOf, makeAnchor, resolveAnchor, spanAt, trimRange } from "./textModel";

const items = [
  { str: "The ", hasEOL: false },
  { str: "quick brown", hasEOL: true },
  { str: "", hasEOL: true },
  { str: "fox", hasEOL: false },
];

describe("buildPageText", () => {
  it("joins items, adds line breaks and records spans per item", () => {
    const page = buildPageText(items);
    expect(page.text).toBe("The quick brown\n\nfox");
    expect(page.spans).toEqual([
      { item: 0, start: 0, end: 4 },
      { item: 1, start: 4, end: 15 },
      { item: 3, start: 17, end: 20 },
    ]);
  });

  it("finds the item at an offset and the line of an offset", () => {
    const page = buildPageText(items);
    expect(spanAt(page, 6)?.item).toBe(1);
    expect(lineOf(page.text, 0)).toBe(0);
    expect(lineOf(page.text, 17)).toBe(2);
  });
});

describe("trimRange", () => {
  it("drops whitespace at both edges", () => {
    expect(trimRange("  hi there \n", 0, 12)).toEqual({ start: 2, end: 10 });
  });
});

describe("anchors", () => {
  const text = "Energy is conserved. Energy is conserved. Momentum is not.";

  it("keeps the place when the text is unchanged", () => {
    const anchor = makeAnchor(text, 30, 48);
    expect(resolveAnchor(text, anchor)).toEqual({ start: 30, end: 48 });
  });

  it("finds the same sentence again when the offsets move", () => {
    const anchor = makeAnchor(text, 30, 48);
    const moved = "New intro. " + text;
    expect(resolveAnchor(moved, anchor)).toEqual({ start: 41, end: 59 });
  });

  it("uses the surrounding text to pick between repeated quotes", () => {
    const anchor = makeAnchor(text, 30, 48); // "Energy is conserved." second occurrence
    const shifted = text.replace("Energy is conserved. Energy", "Energy is conserved. Momentum. Energy");
    expect(resolveAnchor(shifted, anchor)).not.toBeNull();
  });

  it("returns null when the quote is gone", () => {
    const anchor = makeAnchor(text, 0, 6);
    expect(resolveAnchor("Something else entirely", anchor)).toBeNull();
  });
});
