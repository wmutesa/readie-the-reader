import { describe, expect, it } from "vitest";
import { DEFAULT_SCALE, fitScale, stepScale } from "./zoom";

describe("fitScale", () => {
  it("makes the page, plus the comment column, fill the width without overflowing", () => {
    expect(fitScale(700, 500, 0)).toBe(1.4);
    const scale = fitScale(988, 612, 272);
    expect(612 * scale + 272).toBeLessThanOrEqual(988);
    expect(988 - (612 * scale + 272)).toBeLessThan(612 * 0.01 + 1);
  });

  it("stays between the smallest zoom and a comfortable reading size, and waits for a measurement", () => {
    expect(fitScale(100, 612, 0)).toBe(0.5);
    expect(fitScale(10000, 100, 0)).toBe(1.6);
    expect(fitScale(0, 612, 0)).toBe(DEFAULT_SCALE);
  });
});

describe("stepScale", () => {
  it("moves to the next step from a step or from in between", () => {
    expect(stepScale(1.25, 1)).toBe(1.5);
    expect(stepScale(1.25, -1)).toBe(1);
    expect(stepScale(1.09, 1)).toBe(1.25);
    expect(stepScale(1.09, -1)).toBe(1);
  });

  it("stops at the ends", () => {
    expect(stepScale(3, 1)).toBe(3);
    expect(stepScale(0.5, -1)).toBe(0.5);
  });
});
