import { describe, expect, it } from "vitest";
import { buildPageText } from "@readie/pdf";
import { textBoxes, type Measure } from "./exportPdf";
import type { LoadedPage } from "./types";

// A fake page: one run "Hello world" at x = 100, baseline 700, 10pt, 55pt wide (5pt per character).
const items = [{ str: "Hello world", hasEOL: false, transform: [10, 0, 0, 10, 100, 700], width: 55, height: 10, fontFamily: "sans-serif" }];
const page = { page: {} as LoadedPage["page"], text: { ...buildPageText(items), items } } as LoadedPage;
const measure: Measure = (text) => text.length; // every character the same width

describe("textBoxes", () => {
  it("places marked characters in PDF coordinates", () => {
    const [box] = textBoxes(page, 6, 11, measure); // "world"
    expect(box).toEqual({ x: 130, right: 155, baseline: 700, fontSize: 10 });
  });

  it("returns nothing outside the text", () => {
    expect(textBoxes(page, 20, 30, measure)).toEqual([]);
  });
});
