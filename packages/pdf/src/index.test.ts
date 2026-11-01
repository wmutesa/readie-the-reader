import { describe, expect, it } from "vitest";
import { cappedPixelRatio, MAX_CANVAS_PIXELS, PACKAGE_NAME } from "./index";

describe("@prime/pdf", () => {
  it("loads", () => {
    expect(PACKAGE_NAME).toBe("@prime/pdf");
  });
});

describe("cappedPixelRatio", () => {
  it("uses the full screen density for normal page sizes", () => {
    expect(cappedPixelRatio(765, 990, 2)).toBe(2);
  });

  it("lowers the density just enough to stay under the canvas limit", () => {
    const ratio = cappedPixelRatio(1836, 2376, 2); // a page at 300% zoom
    expect(ratio).toBeLessThan(2);
    expect(1836 * ratio * 2376 * ratio).toBeLessThanOrEqual(MAX_CANVAS_PIXELS + 1);
  });
});
