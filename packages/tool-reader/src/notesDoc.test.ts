import { describe, expect, it } from "vitest";
import type { HighlightRecord, NoteRecord, SummaryRecord } from "@prime/storage";
import { insertQuote, legacyNotesToText, notebookBlocks, notesBlocks, notesDocx, notesPdf, quoteLine } from "./notesDoc";

describe("insertQuote", () => {
  it("puts the quote on its own line at the caret, with room to write after it", () => {
    expect(insertQuote("", 0, "the  passage", 3)).toEqual({ text: "“the passage” (p. 3)\n", caret: 21 });
    const r = insertQuote("First thought.", 14, "Q", 2);
    expect(r.text).toBe("First thought.\n\n“Q” (p. 2)\n");
    expect(r.text.slice(r.caret)).toBe("");
  });

  it("can insert in the middle without joining paragraphs", () => {
    const r = insertQuote("A\n\nB", 1, "Q", 1);
    expect(r.text).toBe("A\n\n“Q” (p. 1)\n\nB");
    expect(r.text.slice(r.caret)).toBe("\nB");
  });
});

describe("notebookBlocks", () => {
  it("keeps paragraphs, quotes and bullets as written", () => {
    const blocks = notebookBlocks(`${quoteLine("Energy is conserved.", 4)}\nWhy only in closed systems?\n\n- check eq. 2\n- ask in class`);
    expect(blocks).toEqual([
      { kind: "quote", text: "“Energy is conserved.” (p. 4)" },
      { kind: "paragraph", text: "Why only in closed systems?" },
      { kind: "item", marker: "•", text: "check eq. 2" },
      { kind: "item", marker: "•", text: "ask in class" },
    ]);
  });
});

const note = (p: Partial<NoteRecord>): NoteRecord => ({
  id: "n", fileId: "f", page: 1, kind: "note", text: "", start: 0, end: 0, quote: "", prefix: "", suffix: "", line: 0, resolved: false, replies: [], createdAt: 0, updatedAt: 0, ...p,
});

describe("legacyNotesToText", () => {
  it("turns old card notes into the notes document, in page order", () => {
    const text = legacyNotesToText([note({ page: 2, quote: "late", text: "second" }), note({ page: 1, line: 3, text: "first" })]);
    expect(text).toBe("Page 1, line 3:\nfirst\n\n“late” (p. 2)\nsecond");
  });
});

describe("exports", () => {
  const input = {
    fileName: "Paper.pdf",
    notebook: "My thought.",
    highlights: [{ id: "h", fileId: "f", page: 2, color: "yellow", start: 0, end: 1, quote: "Marked", prefix: "", suffix: "", createdAt: 0 } as HighlightRecord],
    summaries: [{ id: "s", fileId: "f", scope: "page", fromPage: 1, toPage: 1, text: "Short summary.", updatedAt: 0 } as SummaryRecord],
  };

  it("orders notes, summaries and marked passages", () => {
    const headings = notesBlocks(input).filter((b) => b.kind === "heading").map((b) => (b as { text: string }).text);
    expect(headings).toEqual(["Notes", "Summaries", "Page 1", "Marked passages"]);
  });

  it("makes a real PDF and a real Word file", async () => {
    const pdf = new Uint8Array(await notesPdf(input));
    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe("%PDF-");
    const docx = new Uint8Array(await (await notesDocx(input)).arrayBuffer());
    expect([docx[0], docx[1]]).toEqual([0x50, 0x4b]); // a zip, as every .docx is
  });
});

describe("dark downloads", () => {
  it("turns colors into their dark-mode twins: black ink becomes white, light yellow becomes deep yellow", async () => {
    const { darkModeColor, INK_COLORS } = await import("./colors");
    expect(darkModeColor(INK_COLORS.black)).toBe("#FFFFFF");
    expect(darkModeColor("#FFFFFF")).toBe("#000000");
    const deep = darkModeColor("#FCE9A6");
    expect(parseInt(deep.slice(1, 3), 16)).toBeLessThan(110); // dark, but still yellow (red ≈ green > blue)
    expect(parseInt(deep.slice(5, 7), 16)).toBeLessThan(parseInt(deep.slice(3, 5), 16));
  });

  it("makes dark notes PDFs and Word files when asked", async () => {
    const input = { fileName: "Paper.pdf", notebook: "A thought.", highlights: [], summaries: [], dark: true };
    const { PDFDocument, PDFDict, PDFName } = await import("pdf-lib");
    const dark = async (bytes: ArrayBuffer) => {
      const doc = await PDFDocument.load(bytes);
      const states = doc.getPage(0).node.Resources()?.lookupMaybe(PDFName.of("ExtGState"), PDFDict);
      return !!states && states.values().some((v) => String(doc.context.lookup(v, PDFDict).get(PDFName.of("BM"))) === "/Difference");
    };
    expect(await dark(await notesPdf(input))).toBe(true);
    expect(await dark(await notesPdf({ ...input, dark: false }))).toBe(false);
    const word = await notesDocx(input);
    expect(word.size).toBeGreaterThan(1000);
  });
});
