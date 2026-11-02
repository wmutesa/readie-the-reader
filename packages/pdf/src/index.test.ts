import { describe, expect, it } from "vitest";
import { cappedPixelRatio, MAX_CANVAS_PIXELS, PACKAGE_NAME, parsePdfDate } from "./index";

describe("@readie/pdf", () => {
  it("loads", () => {
    expect(PACKAGE_NAME).toBe("@readie/pdf");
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

describe("parsePdfDate", () => {
  it("reads full PDF dates with a time zone", () => {
    expect(parsePdfDate("D:20240115093000+01'00'")?.toISOString()).toBe("2024-01-15T08:30:00.000Z");
    expect(parsePdfDate("D:20240115093000Z")?.toISOString()).toBe("2024-01-15T09:30:00.000Z");
  });

  it("reads short dates and gives up on nonsense", () => {
    expect(parsePdfDate("D:2023")?.getUTCFullYear()).toBe(2023);
    expect(parsePdfDate("yesterday")).toBeUndefined();
    expect(parsePdfDate(undefined)).toBeUndefined();
  });
});
