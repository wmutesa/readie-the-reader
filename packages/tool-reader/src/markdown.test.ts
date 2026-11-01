import { describe, expect, it } from "vitest";
import type { HighlightRecord, NoteRecord, SummaryRecord } from "@prime/storage";
import { exportFileName, notesToMarkdown } from "./markdown";

function note(over: Partial<NoteRecord>): NoteRecord {
  return {
    id: "n", fileId: "f", page: 1, kind: "note", text: "", start: 0, end: 0, quote: "", prefix: "", suffix: "",
    line: 0, resolved: false, replies: [], createdAt: 1, updatedAt: 1, ...over,
  };
}
const highlight: HighlightRecord = {
  id: "h", fileId: "f", page: 2, start: 5, end: 12, color: "yellow", quote: "lazy\ndog", prefix: "", suffix: "", createdAt: 1,
};
const summary: SummaryRecord = { id: "s", fileId: "f", scope: "range", fromPage: 2, toPage: 4, text: "My words.", updatedAt: 1 };

describe("notesToMarkdown", () => {
  it("writes notes in page order with their place, quote and text", () => {
    const md = notesToMarkdown({
      fileName: "Paper.pdf",
      notes: [
        note({ id: "b", page: 4, line: 9, start: 40, quote: "second", text: "Line one\nLine two" }),
        note({ id: "a", page: 1, line: 2, start: 3, quote: "first", text: "Early" }),
      ],
      highlights: [],
      summaries: [],
    });
    expect(md.startsWith("# Notes: Paper\n")).toBe(true);
    expect(md.indexOf("p.1 · l.2")).toBeLessThan(md.indexOf("p.4 · l.9"));
    expect(md).toContain("- **p.4 · l.9** — “second”");
    expect(md).toContain("  Line one\n  Line two");
  });

  it("includes comments with replies and resolved state, highlights and summaries", () => {
    const md = notesToMarkdown({
      fileName: "Paper.pdf",
      notes: [
        note({
          id: "c", kind: "comment", page: 3, line: 1, quote: "claim", text: "Is this right?", resolved: true,
          replies: [{ id: "r", text: "Yes, see eq. 2", createdAt: 5 }],
        }),
      ],
      highlights: [highlight],
      summaries: [summary],
    });
    expect(md).toContain("## Comments");
    expect(md).toContain("**p.3 · l.1** (resolved) — “claim”");
    expect(md).toContain("- Reply: Yes, see eq. 2");
    expect(md).toContain("- p.2 (yellow) — “lazy dog”");
    expect(md).toContain("### Pages 2–4");
    expect(md).toContain("My words.");
  });

  it("says so when nothing is saved", () => {
    const md = notesToMarkdown({ fileName: "x.pdf", notes: [], highlights: [], summaries: [] });
    expect(md).toContain("Nothing saved yet.");
  });
});

describe("exportFileName", () => {
  it("names the download after the PDF", () => {
    expect(exportFileName("My Paper.PDF")).toBe("My Paper-notes.md");
    expect(exportFileName("")).toBe("reader-notes.md");
  });
});

describe("notesToText and notesToHtml", () => {
  const input = {
    fileName: "Paper.pdf",
    notes: [{ id: "a", fileId: "f", page: 1, kind: "note" as const, text: "Early <idea>", start: 3, end: 8, quote: "first", prefix: "", suffix: "", line: 2, resolved: false, replies: [], createdAt: 1, updatedAt: 1 }],
    highlights: [],
    summaries: [],
  };
  it("writes plain text without Markdown marks", async () => {
    const { notesToText } = await import("./markdown");
    const text = notesToText(input);
    expect(text).toContain("Notes: Paper");
    expect(text).toContain("• p.1 · l.2 — “first”");
    expect(text).not.toContain("**");
  });
  it("writes a safe HTML document", async () => {
    const { notesToHtml } = await import("./markdown");
    const html = notesToHtml(input);
    expect(html).toContain("<h1>Notes: Paper</h1>");
    expect(html).toContain("Early &lt;idea&gt;");
    expect(html).toContain("<ul>");
  });
});
