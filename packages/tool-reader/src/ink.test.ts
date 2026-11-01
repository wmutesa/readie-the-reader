import { describe, expect, it } from "vitest";
import { pathFromPoints, thinPoints, touchesStroke, type Point } from "./ink";

describe("thinPoints", () => {
  it("drops jitter but keeps the start and the end", () => {
    const points: Point[] = [[0, 0], [0.1, 0.1], [0.2, 0.1], [5, 5], [5.1, 5.05]];
    expect(thinPoints(points)).toEqual([[0, 0], [5, 5], [5.1, 5.05]]);
  });
});

describe("pathFromPoints", () => {
  it("draws a dot for one point and a curve for several", () => {
    expect(pathFromPoints([[10, 20]])).toBe("M 10 20 l 0.01 0");
    expect(pathFromPoints([[0, 0], [10, 0], [20, 10]])).toBe("M 0 0 Q 10 0 15 5 L 20 10");
    expect(pathFromPoints([])).toBe("");
  });
});

describe("touchesStroke", () => {
  const line: Point[] = [[0, 0], [100, 0]];
  it("finds points on or near the stroke", () => {
    expect(touchesStroke([50, 2], line, 2)).toBe(true);
    expect(touchesStroke([50, 10], line, 2)).toBe(false);
    expect(touchesStroke([104, 0], line, 2)).toBe(true);
  });
  it("is wider for a broad marker stroke", () => {
    expect(touchesStroke([50, 9], line, 14)).toBe(true);
  });
});
