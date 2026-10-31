import { describe, expect, it } from "vitest";
import { findMatches, stepMatch } from "./search";

const pages = ["The quick brown fox.\nA Quick start.", "Nothing here", "quick again"];

describe("findMatches", () => {
  it("finds every match across pages, ignoring case, with exact offsets", () => {
    const matches = findMatches(pages, "quick");
    expect(matches).toEqual([
      { page: 1, start: 4, end: 9 },
      { page: 1, start: 23, end: 28 },
      { page: 3, start: 0, end: 5 },
    ]);
    expect(pages[0]!.slice(23, 28)).toBe("Quick");
  });

  it("matches a phrase across a line break", () => {
    const matches = findMatches(["brown\nfox"], "brown fox");
    expect(matches).toEqual([{ page: 1, start: 0, end: 9 }]);
  });

  it("treats special characters literally", () => {
    expect(findMatches(["a (b) c.d"], "(b)")).toHaveLength(1);
    expect(findMatches(["abcd"], "c.d")).toHaveLength(0);
  });

  it("returns nothing for an empty or blank query", () => {
    expect(findMatches(pages, "")).toEqual([]);
    expect(findMatches(pages, "   ")).toEqual([]);
  });
});

describe("stepMatch", () => {
  it("wraps around in both directions", () => {
    expect(stepMatch(2, 1, 3)).toBe(0);
    expect(stepMatch(0, -1, 3)).toBe(2);
    expect(stepMatch(0, 1, 0)).toBe(0);
  });
});
