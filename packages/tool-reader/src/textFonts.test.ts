import { describe, expect, it } from "vitest";
import { textFontOf } from "./textFonts";

describe("textFontOf", () => {
  it("maps PDF.js's generic families to the bundled fonts", () => {
    expect(textFontOf("sans-serif")).toBe("sans");
    expect(textFontOf("serif")).toBe("serif");
    expect(textFontOf("monospace")).toBe("mono");
  });

  it("recognises common font names, and does not mistake sans-serif for serif", () => {
    expect(textFontOf("Helvetica")).toBe("sans");
    expect(textFontOf("Times New Roman")).toBe("serif");
    expect(textFontOf("Courier New")).toBe("mono");
    expect(textFontOf("Arial, sans-serif")).toBe("sans");
  });

  it("falls back to sans for anything unknown", () => {
    expect(textFontOf("cursive")).toBe("sans");
    expect(textFontOf("")).toBe("sans");
  });
});
