import { describe, expect, it } from "vitest";
import { locationLabel, relativeTime, wordCount } from "./format";

describe("relativeTime", () => {
  const now = 1_000_000_000_000;
  it("describes recent times in plain words", () => {
    expect(relativeTime(now - 5_000, now)).toBe("just now");
    expect(relativeTime(now - 5 * 60_000, now)).toBe("5 min ago");
    expect(relativeTime(now - 3 * 3_600_000, now)).toBe("3 h ago");
  });
});

describe("wordCount", () => {
  it("counts words and ignores extra spaces", () => {
    expect(wordCount("")).toBe(0);
    expect(wordCount("  one   two\nthree ")).toBe(3);
  });
});

describe("locationLabel", () => {
  it("shows the line only when there is one", () => {
    expect(locationLabel(4, 9)).toBe("p.4 · l.9");
    expect(locationLabel(4, 0)).toBe("p.4");
  });
});
