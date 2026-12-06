// The notes document: one free-form page per file, written like a normal document while reading.
// Quoting a passage drops a line like  “the passage” (p. 3)  into it. This module turns that text,
// plus summaries and marked passages, into the export formats: PDF, Word (.docx) and Google Docs
// (a .docx file, which Google Docs opens directly).
import type { HighlightRecord, NoteRecord, ResearchRecord, SummaryRecord } from "@readie/storage";
import type { Block } from "./convert";

export interface NotesInput {
  fileName: string;
  notebook: string;
  highlights: readonly HighlightRecord[];
  summaries: readonly SummaryRecord[];
  /** Dark mode: black pages with white text. */
  dark?: boolean;
}

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();
const byPlace = <T extends { page: number; start: number; createdAt: number }>(a: T, b: T) => a.page - b.page || a.start - b.start || a.createdAt - b.createdAt;

/** A quoted passage as it is written into the notes: “text” (p. N). */
export function quoteLine(quote: string, page: number): string {
  return `“${oneLine(quote)}” (p. ${page})`;
}

const QUOTE = /^“.*”\s*\(p\.\s*\d+\)$/;

/** Old card notes, turned into text for the notes document (done once, when a file is first opened). */
export function legacyNotesToText(notes: readonly NoteRecord[]): string {
  return [...notes]
    .sort(byPlace)
    .map((n) => {
      const lines: string[] = [];
      if (n.quote) lines.push(quoteLine(n.quote, n.page));
      else lines.push(n.line > 0 ? `Page ${n.page}, line ${n.line}:` : `Page ${n.page}:`);
      if (n.text.trim()) lines.push(n.text.trim());
      for (const r of n.replies) if (r.text.trim()) lines.push(`– ${r.text.trim()}`);
      return lines.join("\n");
    })
    .join("\n\n");
}

const scopeTitle = (s: SummaryRecord) => (s.scope === "all" ? "Whole document" : s.fromPage === s.toPage ? `Page ${s.fromPage}` : `Pages ${s.fromPage}–${s.toPage}`);

/** The notes document as blocks: paragraphs, quotes and bulleted lines, as written. */
export function notebookBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  for (const para of text.replace(/\r\n?/g, "\n").split(/\n\s*\n/)) {
    const lines = para.split("\n").map((l) => l.trimEnd()).filter((l) => l.trim() !== "");
    let run: string[] = [];
    const flush = () => {
      if (run.length) blocks.push({ kind: "paragraph", text: run.join("\n") });
      run = [];
    };
    for (const line of lines) {
      const bullet = /^\s*[-*•–]\s+(.*)$/.exec(line);
      if (QUOTE.test(line.trim())) {
        flush();
        blocks.push({ kind: "quote", text: line.trim() });
      } else if (bullet) {
        flush();
        blocks.push({ kind: "item", marker: "•", text: bullet[1]! });
      } else run.push(line);
    }
    flush();
  }
  return blocks;
}

// ---------------------------------------------------------------- formatted notes (HTML)

const escapeHtml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Notes written in the editor are HTML; notes from earlier versions are plain text. */
export const isNotesHtml = (text: string) => /^\s*</.test(text);

const NOTE_TAGS = new Set(["p", "div", "h1", "h2", "h3", "h4", "h5", "h6", "br", "hr", "b", "strong", "i", "em", "u", "s", "span", "font", "blockquote", "ol", "ul", "li"]);

/** Keeps the editor's formatting while treating loaded note HTML as untrusted input. */
export function safeNoteHtml(html: string): string {
  const source = document.createElement("template");
  source.innerHTML = html;
  const output = document.createElement("div");
  const append = (from: ParentNode, to: HTMLElement) => {
    for (const child of from.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) to.append(child.textContent ?? "");
      if (!(child instanceof HTMLElement)) continue;
      const tag = child.localName;
      if (!NOTE_TAGS.has(tag)) {
        if (!["script", "style", "template", "iframe", "object"].includes(tag)) append(child, to);
        continue;
      }
      const el = document.createElement(tag === "font" ? "span" : tag);
      if (tag === "p" && child.classList.contains("nq")) el.className = "nq";
      if (["blockquote", "div", "p"].includes(tag) && /^(40|80|120|160|200|240)px$/.test(child.style.marginLeft)) {
        el.style.marginLeft = child.style.marginLeft;
      }
      if (tag === "span" || tag === "font") {
        el.style.color = child.style.color || (tag === "font" ? child.getAttribute("color") ?? "" : "");
        el.style.backgroundColor = child.style.backgroundColor;
        el.style.fontWeight = child.style.fontWeight;
        el.style.fontStyle = child.style.fontStyle;
        const decoration = child.style.textDecorationLine || child.style.textDecoration;
        if (/^(underline|line-through)( (underline|line-through))?$/.test(decoration)) {
          el.style.textDecorationLine = decoration;
        }
      }
      append(child, el);
      to.append(el);
    }
  };
  append(source.content, output);
  return output.innerHTML;
}

/** Turns plain-text notes into the editor's HTML (quotes, bullets and paragraphs kept). Only supported formatting is rendered. */
export function notesToHtml(text: string): string {
  if (!text.trim()) return "";
  if (isNotesHtml(text)) return safeNoteHtml(text);
  return notebookBlocks(text)
    .map((b) => {
      if (b.kind === "quote") return `<p class="nq">${escapeHtml(b.text)}</p>`;
      if (b.kind === "item") return `<ul><li>${escapeHtml(b.text)}</li></ul>`;
      if (b.kind === "paragraph") return `<p>${escapeHtml(b.text).replace(/\n/g, "<br>")}</p>`;
      return "";
    })
    .join("")
    .replace(/<\/ul><ul>/g, "");
}

/** The plain words of the notes (for counting and checks). */
export function notesPlainText(text: string): string {
  if (!isNotesHtml(text)) return text;
  if (typeof DOMParser === "undefined") return text.replace(/<[^>]+>/g, " ");
  const doc = new DOMParser().parseFromString(text, "text/html");
  doc.querySelectorAll("p, li, h1, h2, h3, blockquote, div, br").forEach((el) => el.append(" "));
  return doc.body.textContent ?? "";
}

/** A ready-made note format, as editor HTML. */
export const NOTES_TEMPLATE_HTML = [
  "Source and topic",
  "Main claim (one sentence, in my own words)",
  "Evidence and method",
  "Key terms",
  "Questions I still have",
  "Summary (2–3 sentences, written without looking)",
  "Connections (lectures, other readings, my project)",
]
  .map((h, i) => `<h3>${escapeHtml(h)}</h3>${[2, 3, 4, 6].includes(i) ? "<ul><li><br></li></ul>" : "<p><br></p>"}`)
  .join("");

/** Formatted notes as blocks for the PDF and Word downloads: headings, paragraphs, lists, boxes, quotes. */
export function htmlNotesBlocks(html: string): Block[] {
  if (typeof DOMParser === "undefined") return notebookBlocks(html.replace(/<[^>]+>/g, "\n"));
  const doc = new DOMParser().parseFromString(html, "text/html");
  const blocks: Block[] = [];
  const runsOf = (el: Element) => {
    const runs: { text: string; bold?: boolean; italic?: boolean }[] = [];
    const walk = (node: Node, bold: boolean, italic: boolean) => {
      for (const child of Array.from(node.childNodes)) {
        if (child.nodeType === 3) runs.push({ text: child.textContent ?? "", ...(bold ? { bold } : {}), ...(italic ? { italic } : {}) });
        else if (child instanceof Element) {
          const tag = child.tagName;
          if (tag === "BR") runs.push({ text: "\n" });
          else walk(child, bold || tag === "B" || tag === "STRONG", italic || tag === "I" || tag === "EM");
        }
      }
    };
    walk(el, false, false);
    const text = runs.map((r) => r.text).join("").replace(/[ \t]+/g, " ").trim();
    return { text, runs: runs.some((r) => r.bold || r.italic) ? runs : undefined };
  };
  const list = (el: Element, ordered: boolean, level: number) => {
    let n = 1;
    for (const li of Array.from(el.children).filter((c) => c.tagName === "LI")) {
      const own = li.cloneNode(true) as Element;
      own.querySelectorAll("ul, ol").forEach((x) => x.remove());
      const { text, runs } = runsOf(own);
      if (text) blocks.push({ kind: "item", marker: ordered ? `${n}.` : "•", text, ...(level ? { level } : {}), ...(runs ? { runs } : {}) });
      n++;
      for (const sub of Array.from(li.children).filter((c) => c.tagName === "UL" || c.tagName === "OL")) list(sub, sub.tagName === "OL", Math.min(3, level + 1));
    }
  };
  for (const el of Array.from(doc.body.children)) {
    const tag = el.tagName;
    if (tag === "UL" || tag === "OL") list(el, tag === "OL", 0);
    else if (tag === "HR") blocks.push({ kind: "rule" });
    else {
      const { text, runs } = runsOf(el);
      if (!text) continue;
      if (/^H[1-6]$/.test(tag)) blocks.push({ kind: "heading", level: 3, text });
      else if (tag === "BLOCKQUOTE" || el.classList.contains("nq")) blocks.push({ kind: "quote", text });
      else blocks.push({ kind: "paragraph", text, ...(runs ? { runs } : {}) });
    }
  }
  return blocks;
}

/** Everything written about one file, in reading order: notes, summaries, then marked passages. */
export function notesBlocks({ notebook, highlights, summaries }: NotesInput): Block[] {
  const blocks: Block[] = [];
  const written = isNotesHtml(notebook) ? htmlNotesBlocks(notebook) : notebookBlocks(notebook);
  if (written.length) blocks.push({ kind: "heading", level: 2, text: "Notes" }, ...written);
  const sums = summaries.filter((s) => s.text.trim()).sort((a, b) => a.fromPage - b.fromPage);
  if (sums.length) {
    blocks.push({ kind: "heading", level: 2, text: "Summaries" });
    for (const s of sums) blocks.push({ kind: "heading", level: 4, text: scopeTitle(s) }, ...notebookBlocks(s.text));
  }
  const marks = [...highlights].sort(byPlace);
  if (marks.length) {
    blocks.push({ kind: "heading", level: 2, text: "Marked passages" });
    for (const h of marks) {
      const style = h.style === "underline" ? "underlined" : h.style === "strike" ? "struck through" : "highlighted";
      blocks.push({ kind: "item", marker: "•", text: `p. ${h.page} (${style}) — “${oneLine(h.quote)}”` });
    }
  }
  return blocks;
}

export const docTitle = (fileName: string) => fileName.replace(/\.[a-z0-9]{1,5}$/i, "").trim() || "Document";
const subtitle = (fileName: string) => `${fileName} · Readie · ${new Date().toLocaleDateString(undefined, { dateStyle: "long" })}`;

/** The notes as a PDF. */
export async function notesPdf(input: NotesInput): Promise<ArrayBuffer> {
  const { blocksToPdf } = await import("./convert"); // the PDF maker loads only when needed
  return blocksToPdf(withPlaceholder(notesBlocks(input)), { title: `Notes: ${docTitle(input.fileName)}`, subtitle: subtitle(input.fileName) }, { dark: input.dark });
}

/** The notes as a Word document (.docx). Google Docs, Pages and LibreOffice open it too. */
export async function notesDocx(input: NotesInput): Promise<Blob> {
  return blocksToDocx(withPlaceholder(notesBlocks(input)), { title: `Notes: ${docTitle(input.fileName)}`, subtitle: subtitle(input.fileName), dark: !!input.dark });
}

const withPlaceholder = (blocks: Block[]): Block[] => (blocks.length ? blocks : [{ kind: "paragraph", text: "No notes yet." }]);

/**
 * Every document's notes in one list, each under its file name: the "one combined file" that Readie
 * keeps in a notes folder. Documents without notes, summaries or marks are left out.
 */
export function combinedBlocks(inputs: readonly NotesInput[]): Block[] {
  const blocks: Block[] = [];
  for (const input of inputs) {
    const own = notesBlocks(input);
    if (own.length) blocks.push({ kind: "heading", level: 1, text: docTitle(input.fileName) }, ...own);
  }
  return blocks;
}

/** The combined notes as a PDF. */
export async function combinedNotesPdf(inputs: readonly NotesInput[], dark: boolean): Promise<ArrayBuffer> {
  const { blocksToPdf } = await import("./convert");
  return blocksToPdf(withPlaceholder(combinedBlocks(inputs)), { title: "Readie notes", subtitle: `All documents · ${new Date().toLocaleDateString(undefined, { dateStyle: "long" })}` }, { dark });
}

/** The combined notes as a Word document. */
export async function combinedNotesDocx(inputs: readonly NotesInput[], dark: boolean): Promise<Blob> {
  return blocksToDocx(withPlaceholder(combinedBlocks(inputs)), { title: "Readie notes", subtitle: `All documents · ${new Date().toLocaleDateString(undefined, { dateStyle: "long" })}`, dark });
}

/** Writes blocks as a Word document (shared by the single-document and combined exports). */
export async function blocksToDocx(blocks: Block[], opts: { title: string; subtitle: string; dark: boolean }): Promise<Blob> {
  const { AlignmentType, Document, HeadingLevel, Packer, Paragraph, TextRun } = await import("docx");
  const font = "Times New Roman";
  const dark = opts.dark;
  const ink = dark ? "FFFFFF" : "000000";
  const muted = (light: string) => (dark ? "BBBBBB" : light);
  const text = (t: string, o: { italics?: boolean; bold?: boolean; color?: string; size?: number } = {}) =>
    t.split("\n").map((line, i) => new TextRun({ text: line, break: i > 0 ? 1 : 0, font, size: o.size ?? 24, color: ink, ...o }));
  const children = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: text(opts.title, { size: 40 }) }),
    new Paragraph({ spacing: { after: 240 }, children: text(opts.subtitle, { color: muted("666666"), size: 20 }) }),
  ];
  for (const b of blocks) {
    if (b.kind === "heading") children.push(new Paragraph({ heading: b.level <= 2 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_3, spacing: { before: 240, after: 120 }, children: text(b.text, { bold: true }) }));
    else if (b.kind === "quote") children.push(new Paragraph({ indent: { left: 567 }, spacing: { after: 120 }, children: text(b.text, { italics: true, color: muted("444444") }) }));
    else if (b.kind === "item") children.push(new Paragraph({ bullet: { level: 0 }, children: text(b.text) }));
    else if (b.kind === "rule") children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: text("* * *") }));
    else if (b.kind === "paragraph" || b.kind === "code") children.push(new Paragraph({ spacing: { after: 160, line: 312 }, children: text(b.text) }));
  }
  const doc = new Document({
    creator: "Readie",
    title: opts.title,
    ...(dark ? { background: { color: "000000" } } : {}),
    sections: [{ children }],
  });
  return Packer.toBlob(doc);
}

const md = (text: string) => text.replace(/[\\`*_{}[\]()#+.!<>|~-]/g, "\\$&");
const quoteMarkdown = (text: string) => text.split(/\r?\n/).map((line) => `> ${md(line)}`).join("\n");

export function notesMarkdown(input: NotesInput, research?: ResearchRecord, related: string[] = []): string {
  const lines = [`# ${md(docTitle(input.fileName))}`, ""];
  for (const block of notesBlocks(input)) {
    if (block.kind === "rule") lines.push("---", "");
    if (block.kind === "heading") lines.push(`${"#".repeat(block.level)} ${md(block.text)}`, "");
    if (block.kind === "quote") lines.push(quoteMarkdown(block.text), "");
    if (block.kind === "item") lines.push(`${"  ".repeat(block.level ?? 0)}${/^\d+\.$/.test(block.marker) ? block.marker : "-"} ${md(block.text)}`);
    if (block.kind === "paragraph") lines.push(block.runs?.map((run) => {
      const text = md(run.text.trim());
      if (!text) return run.text;
      return run.text.replace(run.text.trim(), () => run.bold && run.italic ? `***${text}***` : run.bold ? `**${text}**` : run.italic ? `*${text}*` : text);
    }).join("") ?? md(block.text), "");
  }
  if (research) {
    lines.push("", "## Research report", "", `- Status: ${research.status}`, `- Priority: ${research.priority}`);
    if (research.reviewDate) lines.push(`- Review date: ${md(research.reviewDate)}`);
    if (research.tags.length) lines.push(`- Tags: ${research.tags.map(md).join(", ")}`);
    if (related.length) lines.push("", "### Linked documents", "", ...related.map((name) => `- ${md(name)}`));
    if (research.passages.length) {
      const lookup = new Map(research.passages.map((passage, index) => [passage.id, { ...passage, index: index + 1 }]));
      lines.push("", "### Saved passages", "");
      for (const passage of lookup.values()) {
        lines.push(`#### Passage ${passage.index} · page ${passage.page}`, "", quoteMarkdown(passage.quote), "");
      }
      if (research.connections.length) lines.push("### Connections", "");
      for (const edge of research.connections) {
        const from = lookup.get(edge.from);
        const to = lookup.get(edge.to);
        if (!from || !to) continue;
        lines.push(`- Passage ${from.index} (p. ${from.page}) → Passage ${to.index} (p. ${to.page}) · ${md(edge.marker)} ${edge.relation} · ${edge.color}${edge.dashed ? ", dashed" : ""}`);
      }
    }
    if (research.activity.length) {
      lines.push("", "### Activity", "");
      for (const entry of research.activity) lines.push(`- ${new Date(entry.at).toISOString().slice(0, 10)} · ${md(oneLine(entry.text))}`);
    }
  }
  return lines.join("\n").trimEnd() + "\n";
}
