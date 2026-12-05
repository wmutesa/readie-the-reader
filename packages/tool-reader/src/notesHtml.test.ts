// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { htmlNotesBlocks, isNotesHtml, notesBlocks, notesPlainText, notesToHtml, NOTES_TEMPLATE_HTML } from "./notesDoc";

describe("formatted notes (HTML from the notes editor)", () => {
  it("tells HTML notes from plain text written by earlier versions", () => {
    expect(isNotesHtml("<p>Hello</p>")).toBe(true);
    expect(isNotesHtml("Just text, a < b")).toBe(false);
  });

  it("turns old plain-text notes into paragraphs and quotes", () => {
    const html = notesToHtml("First line\n“a quote” (p. 2)\n- a point");
    expect(html).toContain("<p>First line</p>");
    expect(html).toContain('<p class="nq">“a quote” (p. 2)</p>');
    expect(html).toContain("<li>a point</li>");
    expect(notesToHtml("<p>kept</p>")).toBe("<p>kept</p>");
  });

  it("preserves supported note formatting and drops active content from a backup", () => {
    const html = notesToHtml('<p class="nq" id="ignored"><span style="background-color: yellow; position: fixed">quote</span><img src="https://example.com/image.png"><script>ignored</script></p>');
    expect(html).toBe('<p class="nq"><span style="background-color: yellow;">quote</span></p>');
  });

  it("reads headings, bullets, numbering, boxes, dividers and quotes for the downloads", () => {
    const blocks = htmlNotesBlocks('<h3>Method</h3><ul><li>one</li></ul><ol><li>first</li></ol><blockquote>boxed</blockquote><hr><p class="nq">“q” (p. 1)</p><p><b>bold</b> text</p>');
    expect(blocks.map((b) => b.kind)).toEqual(["heading", "item", "item", "quote", "rule", "quote", "paragraph"]);
    const all = notesBlocks({ notebook: "<p>x</p>", highlights: [], summaries: [] } as unknown as Parameters<typeof notesBlocks>[0]);
    expect(all.map((b) => b.kind)).toContain("paragraph");
  });

  it("gives plain text for the word count", () => {
    expect(notesPlainText("<h3>A</h3><p>two words</p>").split(/\s+/).filter(Boolean)).toEqual(["A", "two", "words"]);
    expect(notesPlainText(NOTES_TEMPLATE_HTML)).toContain("Key terms");
  });
});
