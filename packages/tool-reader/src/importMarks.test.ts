import { describe, expect, it } from "vitest";
import { buildPageText, type PdfTextItem } from "@readie/pdf";
import { nearestColor, rangeForQuad, recordsFromMarkup } from "./importMarks";

// Two words on one line: "Energy" (x 40–100) and " is" (x 100–120), baseline y 200, 16 points high.
const item = (str: string, x: number, width: number): PdfTextItem => ({ str, hasEOL: false, transform: [1, 0, 0, 1, x, 200], width, height: 16, fontFamily: "serif" });
const items = [item("Energy", 40, 60), item(" is", 100, 20)];
const text = { ...buildPageText(items), items };

describe("PDF markup becomes Readie marks", () => {
  it("a text box covering both words gives their characters", () => {
    // A box from x 40 to 120 across the line.
    const quad = [40, 218, 120, 218, 40, 198, 120, 198];
    expect(text.text).toBe("Energy is");
    expect(rangeForQuad(quad, text)).toEqual({ start: 0, end: 9 });
  });

  it("a box covering part of a word gives only the characters under it", () => {
    // From x 40 to 70: half of "Energy" (6 letters, 60 points wide): the first 3 letters.
    const quad = [40, 218, 70, 218, 40, 198, 70, 198];
    expect(rangeForQuad(quad, text)).toEqual({ start: 0, end: 3 });
  });

  it("a box above the text gives nothing", () => {
    const quad = [40, 300, 120, 300, 40, 280, 120, 280];
    expect(rangeForQuad(quad, text)).toBeNull();
  });

  it("a highlight becomes a highlight record with its quote and context", () => {
    const markup = [{ subtype: "Highlight" as const, quads: [[40, 218, 120, 218, 40, 198, 120, 198]], inkPaths: [], color: [255, 230, 150] as [number, number, number] }];
    const { highlights, drawings } = recordsFromMarkup(markup, { number: 2, view: [0, 0, 400, 300], text }, "file-1", 123);
    expect(drawings).toHaveLength(0);
    expect(highlights).toHaveLength(1);
    expect(highlights[0]).toMatchObject({ fileId: "file-1", page: 2, start: 0, end: 9, quote: "Energy is", style: "highlight", color: "yellow", tone: "light", createdAt: 123 });
  });

  it("underline and strike-through keep their style", () => {
    const quad = [40, 218, 120, 218, 40, 198, 120, 198];
    const under = recordsFromMarkup([{ subtype: "Underline", quads: [quad], inkPaths: [], color: null }], { number: 1, view: [0, 0, 400, 300], text }, "f", 1).highlights[0];
    const strike = recordsFromMarkup([{ subtype: "StrikeOut", quads: [quad], inkPaths: [], color: null }], { number: 1, view: [0, 0, 400, 300], text }, "f", 1).highlights[0];
    expect(under?.style).toBe("underline");
    expect(strike?.style).toBe("strike");
  });

  it("an ink stroke becomes a pen drawing from the page's top-left corner", () => {
    const markup = [{ subtype: "Ink" as const, quads: [], inkPaths: [[100, 100, 200, 150]], color: [0, 0, 0] as [number, number, number] }];
    const { drawings } = recordsFromMarkup(markup, { number: 3, view: [0, 0, 400, 300], text }, "f", 5);
    expect(drawings).toHaveLength(1);
    expect(drawings[0]).toMatchObject({ page: 3, tool: "pen", color: "black", points: [[100, 200], [200, 150]] });
  });

  it("the nearest palette colour is chosen", () => {
    expect(nearestColor([252, 233, 166])).toBe("yellow");
    expect(nearestColor([210, 237, 223])).toBe("green");
    expect(nearestColor(null)).toBe("yellow");
  });
});
