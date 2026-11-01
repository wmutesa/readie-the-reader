// @vitest-environment jsdom
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { blocksToPdf, detectType, htmlToBlocks, markdownToBlocks, normalizeUrl, sanitizeForFont, textToBlocks, wrapText } from "./convert";

describe("detectType", () => {
  it("knows documents by type or name", () => {
    expect(detectType("paper.pdf", "")).toBe("pdf");
    expect(detectType("scan.JPG", "")).toBe("image");
    expect(detectType("essay.docx", "")).toBe("docx");
    expect(detectType("readme.md", "")).toBe("markdown");
    expect(detectType("page.htm", "")).toBe("html");
    expect(detectType("notes.txt", "text/plain")).toBe("text");
    expect(detectType("data.xlsx", "")).toBeNull();
  });
});

describe("markdownToBlocks", () => {
  it("reads headings, paragraphs, lists, quotes, code and rules", () => {
    const blocks = markdownToBlocks("# Title\n\nSome **bold** and *italic* text\ncontinues here.\n\n- one\n2. two\n\n> quoted\n\n```\nx = 1\n```\n\n---\n");
    expect(blocks).toEqual([
      { kind: "heading", level: 1, text: "Title" },
      { kind: "paragraph", text: "Some bold and italic text continues here." },
      { kind: "item", marker: "•", text: "one" },
      { kind: "item", marker: "2.", text: "two" },
      { kind: "quote", text: "quoted" },
      { kind: "code", text: "x = 1" },
      { kind: "rule" },
    ]);
  });
});

describe("textToBlocks", () => {
  it("splits paragraphs at blank lines and keeps line breaks", () => {
    expect(textToBlocks("a\nb\n\n\nc")).toEqual([{ kind: "paragraph", text: "a\nb" }, { kind: "paragraph", text: "c" }]);
  });
});

describe("htmlToBlocks", () => {
  it("keeps the article and drops menus, scripts and footers", () => {
    const { title, blocks } = htmlToBlocks(`<html><head><title>Energy</title></head><body>
      <nav>Home | About</nav><script>alert(1)</script>
      <article><h1>Conservation</h1><p>Energy is   conserved.</p><ul><li>First</li><li>Second</li></ul>
      <blockquote>A quote</blockquote><table><tr><td>a</td><td>b</td></tr></table></article>
      <footer>© 2026</footer></body></html>`);
    expect(title).toBe("Energy");
    expect(blocks).toEqual([
      { kind: "heading", level: 1, text: "Conservation" },
      { kind: "paragraph", text: "Energy is conserved." },
      { kind: "item", marker: "•", text: "First" },
      { kind: "item", marker: "•", text: "Second" },
      { kind: "quote", text: "A quote" },
      { kind: "paragraph", text: "a  |  b" },
    ]);
  });
});

describe("wrapText", () => {
  const measure = (s: string) => s.length; // one unit per character
  it("wraps at the width, keeps line breaks and splits very long words", () => {
    expect(wrapText("aa bb cc", 5, measure)).toEqual(["aa bb", "cc"]);
    expect(wrapText("line1\nline2", 20, measure)).toEqual(["line1", "line2"]);
    expect(wrapText("abcdefghij", 4, measure)).toEqual(["abcd", "efgh", "ij"]);
  });
});

describe("sanitizeForFont", () => {
  it("keeps supported characters, simplifies accents it cannot show, marks the rest", () => {
    const supported = new Set([..."abc é?".split("").map((c) => c.codePointAt(0)!)]);
    expect(sanitizeForFont("abc é", supported)).toBe("abc é");
    expect(sanitizeForFont("ā", supported)).toBe("a");
    expect(sanitizeForFont("Ω", supported)).toBe("?");
  });
});

describe("normalizeUrl", () => {
  it("adds https and refuses other kinds of links", () => {
    expect(normalizeUrl("example.com/a")).toBe("https://example.com/a");
    expect(normalizeUrl("http://x.org")).toBe("http://x.org/");
    expect(() => normalizeUrl("javascript:alert(1)")).toThrow();
  });
});

describe("blocksToPdf", () => {
  it("typesets blocks into a real PDF, adding pages as needed", async () => {
    const long = Array.from({ length: 120 }, (_, i) => ({ kind: "paragraph" as const, text: `Paragraph ${i} about momentum and energy.` }));
    const bytes = await blocksToPdf([{ kind: "heading", level: 1, text: "Notes" }, ...long], { title: "My notes", subtitle: "notes.txt" });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThan(1);
    expect(doc.getTitle()).toBe("My notes");
  });
});

describe("opening any kind of link", () => {
  it("judges a download by its first bytes, not only by what the site says it is", async () => {
    const { sniffType } = await import("./convert");
    const bytes = (s: string) => new TextEncoder().encode(s);
    expect(sniffType(bytes("%PDF-1.7 ..."), "application/octet-stream", "download")).toBe("pdf");
    expect(sniffType(bytes("<!doctype html><title>x</title>"), "", "page")).toBe("html");
    expect(sniffType(new Uint8Array([0x50, 0x4b, 3, 4]), "application/octet-stream", "essay.docx")).toBe("docx");
    expect(sniffType(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), "", "pic")).toBe("image");
    expect(sniffType(bytes("# Title"), "text/plain", "readme.md")).toBe("markdown");
    expect(sniffType(bytes("plain words"), "text/plain", "notes")).toBe("text");
  });

  it("never shows a raw HTML error page as the message", async () => {
    const { linkErrorMessage } = await import("./convert");
    expect(linkErrorMessage(500, "<!DOCTYPE html><html><body>Error 1101 Worker threw exception</body></html>")).toMatch(/could not be opened \(error 500\)/);
    expect(linkErrorMessage(504, "")).toMatch(/too long/);
    expect(linkErrorMessage(502, "The site answered with an error (404). The page was not found.")).toBe("The site answered with an error (404). The page was not found.");
  });
});
