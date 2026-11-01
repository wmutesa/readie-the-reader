import { describe, expect, it } from "vitest";
import { densify, eraseFromStroke, pathFromPoints, thinPoints, touchesStroke, type Point } from "./ink";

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

describe("eraseFromStroke", () => {
  const line: Point[] = Array.from({ length: 21 }, (_, i) => [i * 5, 0] as Point); // 0..100

  it("cuts out only the part under the eraser and keeps both ends", () => {
    const pieces = eraseFromStroke(line, [50, 0], 12);
    expect(pieces).toHaveLength(2);
    expect(pieces[0]![pieces[0]!.length - 1]![0]).toBeLessThan(40);
    expect(pieces[1]![0]![0]).toBeGreaterThan(60);
  });

  it("leaves an untouched stroke whole, and removes one that is fully covered", () => {
    expect(eraseFromStroke(line, [50, 40], 5)).toEqual([line]);
    expect(eraseFromStroke([[0, 0], [1, 0]], [0.5, 0], 5)).toEqual([]);
  });
});

describe("densify", () => {
  it("adds points along long segments", () => {
    const dense = densify([[0, 0], [10, 0]], 2);
    expect(dense.length).toBeGreaterThan(4);
    expect(dense[0]).toEqual([0, 0]);
    expect(dense[dense.length - 1]).toEqual([10, 0]);
  });
});
