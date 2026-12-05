// @vitest-environment jsdom
import { PDFDocument } from "pdf-lib";
import { describe, expect, it, vi } from "vitest";
import { blocksToPdf, convertUrl, dataUrlImage, detectType, htmlToBlocks, loadImages, markdownRuns, markdownToBlocks, normalizeUrl, sanitizeForFont, textToBlocks, wrapText } from "./convert";

describe("detectType", () => {
  it("knows documents by type or name", () => {
    expect(detectType("paper.pdf", "")).toBe("pdf");
    expect(detectType("scan.JPG", "image/jpeg")).toBeNull(); // pictures are not opened as documents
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
      { kind: "paragraph", text: "Some bold and italic text continues here.", runs: [{ text: "Some " }, { text: "bold", bold: true }, { text: " and " }, { text: "italic", italic: true }, { text: " text continues here." }] },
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
      { kind: "table", header: false, rows: [[[{ text: "a" }], [{ text: "b" }]]] },
    ]);
  });

  it("keeps bold, italic, code, links, nested lists, tables with headers and pictures", () => {
    const { blocks } = htmlToBlocks(
      `<article><p>Read <b>this</b>, <em>then</em> run <code>x()</code> — see <a href="/docs">the docs</a>.</p>
       <ol><li>First<ul><li>inner</li></ul></li><li>Second</li></ol>
       <table><thead><tr><th>Bob</th><th>Q</th></tr></thead><tbody><tr><td>Sphere</td><td>410</td></tr></tbody></table>
       <figure><img src="fig.png" alt="Plot"><figcaption>Figure 1</figcaption></figure></article>`,
      "https://example.com/paper/",
    );
    expect(blocks[0]).toMatchObject({
      kind: "paragraph",
      text: "Read this, then run x() — see the docs.",
      runs: [{ text: "Read " }, { text: "this", bold: true }, { text: ", " }, { text: "then", italic: true }, { text: " run " }, { text: "x()", code: true }, { text: " — see " }, { text: "the docs", link: "https://example.com/docs" }, { text: "." }],
    });
    expect(blocks.slice(1, 4)).toEqual([
      { kind: "item", marker: "1.", text: "First" },
      { kind: "item", marker: "•", text: "inner", level: 1 },
      { kind: "item", marker: "2.", text: "Second" },
    ]);
    expect(blocks[4]).toMatchObject({ kind: "table", header: true, rows: [[[{ text: "Bob", bold: true }], [{ text: "Q", bold: true }]], [[{ text: "Sphere" }], [{ text: "410" }]]] });
    expect(blocks[5]).toEqual({ kind: "image", src: "https://example.com/paper/fig.png", alt: "Plot" });
    expect(blocks[6]).toMatchObject({ kind: "paragraph", text: "Figure 1" });
  });
});

describe("Markdown formatting", () => {
  it("reads inline marks, nested lists, tables and pictures", () => {
    expect(markdownRuns("a **b** `c` [d](http://x.org)")).toEqual([{ text: "a " }, { text: "b", bold: true }, { text: " " }, { text: "c", code: true }, { text: " " }, { text: "d", link: "http://x.org" }]);
    const blocks = markdownToBlocks("- top\n  - inner\n\n| A | B |\n|---|---|\n| 1 | **2** |\n\n![Plot](data:image/png;base64,AAAA)\n");
    expect(blocks[1]).toEqual({ kind: "item", marker: "•", text: "inner", level: 1 });
    expect(blocks[2]).toEqual({ kind: "table", header: true, rows: [[[{ text: "A" }], [{ text: "B" }]], [[{ text: "1" }], [{ text: "2", bold: true }]]] });
    expect(blocks[3]).toEqual({ kind: "image", src: "data:image/png;base64,AAAA", alt: "Plot" });
  });
});

describe("pictures in documents", () => {
  it("reads data: pictures, and leaves out the ones that cannot be loaded", async () => {
    expect(dataUrlImage("data:image/png;base64,iVBORw0K")).toMatchObject({ mime: "image/png" });
    expect(dataUrlImage("https://x.org/a.png")).toBeNull();
    const blocks = await loadImages(
      [{ kind: "paragraph", text: "a" }, { kind: "image", src: "ok" }, { kind: "image", src: "missing" }],
      async (src) => (src === "ok" ? { data: new Uint8Array([1]), mime: "image/png" } : null),
    );
    expect(blocks.map((b) => b.kind)).toEqual(["paragraph", "image"]);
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
    const table = { kind: "table" as const, header: true, rows: [[[{ text: "A", bold: true }], [{ text: "B", bold: true }]], [[{ text: "1" }], [{ text: "a long cell that has to wrap onto several lines inside its column" }]]] };
    const rich = { kind: "paragraph" as const, text: "x", runs: [{ text: "Bold", bold: true }, { text: " and " }, { text: "code", code: true }, { text: " and " }, { text: "link", link: "https://x.org" }] };
    const bytes = await blocksToPdf([{ kind: "heading", level: 1, text: "Notes" }, rich, table, { kind: "code", text: "let x = 1;\n".repeat(80) }, ...long], { title: "My notes", subtitle: "notes.txt" });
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


it("gives a clear retry message when a link download is interrupted after headers", async () => {
  const body = new ReadableStream({ start(controller) { controller.error(new Error("connection ended")); } });
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(body));
  try {
    await expect(convertUrl("https://example.com/paper.pdf")).rejects.toThrow("The link download did not finish");
  } finally {
    fetch.mockRestore();
  }
});
