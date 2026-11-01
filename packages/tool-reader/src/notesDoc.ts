// The notes document: one free-form page per file, written like a normal document while reading.
// Quoting a passage drops a line like  “the passage” (p. 3)  into it. This module turns that text,
// plus summaries and marked passages, into the export formats: PDF, Word (.docx) and Google Docs
// (a .docx file, which Google Docs opens directly).
import type { HighlightRecord, NoteRecord, SummaryRecord } from "@prime/storage";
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

/** Inserts a quote into the notes at the caret, on its own line, and leaves an empty line after it to write on. */
export function insertQuote(text: string, caret: number, quote: string, page: number): { text: string; caret: number } {
  const at = Math.max(0, Math.min(caret, text.length));
  const before = text.slice(0, at);
  const after = text.slice(at);
  const lead = before === "" ? "" : before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const inserted = `${lead}${quoteLine(quote, page)}`;
  const tail = after.startsWith("\n") ? after : `\n${after}`;
  return { text: before + inserted + tail, caret: before.length + inserted.length + 1 };
}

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

/** Everything written about one file, in reading order: notes, summaries, then marked passages. */
export function notesBlocks({ notebook, highlights, summaries }: NotesInput): Block[] {
  const blocks: Block[] = [];
  const written = notebookBlocks(notebook);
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
const subtitle = (fileName: string) => `${fileName} · PRIME Reader · ${new Date().toLocaleDateString(undefined, { dateStyle: "long" })}`;

/** The notes as a PDF. */
export async function notesPdf(input: NotesInput): Promise<ArrayBuffer> {
  const blocks = notesBlocks(input);
  const { blocksToPdf } = await import("./convert"); // the PDF maker loads only when needed
  return blocksToPdf(blocks.length ? blocks : [{ kind: "paragraph", text: "No notes yet." }], { title: `Notes: ${docTitle(input.fileName)}`, subtitle: subtitle(input.fileName) }, { dark: input.dark });
}

/** The notes as a Word document (.docx). Google Docs, Pages and LibreOffice open it too. */
export async function notesDocx(input: NotesInput): Promise<Blob> {
  const { AlignmentType, Document, HeadingLevel, Packer, Paragraph, TextRun } = await import("docx");
  const font = "Times New Roman";
  const dark = !!input.dark;
  const ink = dark ? "FFFFFF" : "000000";
  const muted = (light: string) => (dark ? "BBBBBB" : light);
  const text = (t: string, opts: { italics?: boolean; bold?: boolean; color?: string; size?: number } = {}) =>
    t.split("\n").map((line, i) => new TextRun({ text: line, break: i > 0 ? 1 : 0, font, size: opts.size ?? 24, color: ink, ...opts }));
  const children = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: text(`Notes: ${docTitle(input.fileName)}`, { size: 40 }) }),
    new Paragraph({ spacing: { after: 240 }, children: text(subtitle(input.fileName), { color: muted("666666"), size: 20 }) }),
  ];
  const blocks = notesBlocks(input);
  for (const b of blocks.length ? blocks : [{ kind: "paragraph", text: "No notes yet." } as Block]) {
    if (b.kind === "heading") children.push(new Paragraph({ heading: b.level <= 2 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_3, spacing: { before: 240, after: 120 }, children: text(b.text, { bold: true, size: b.level <= 2 ? 30 : 24 }) }));
    else if (b.kind === "quote") children.push(new Paragraph({ indent: { left: 567 }, spacing: { after: 120 }, children: text(b.text, { italics: true, color: muted("444444") }) }));
    else if (b.kind === "item") children.push(new Paragraph({ bullet: { level: 0 }, children: text(b.text) }));
    else if (b.kind === "rule") children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: text("* * *") }));
    else if (b.kind === "paragraph" || b.kind === "code") children.push(new Paragraph({ spacing: { after: 160, line: 312 }, children: text(b.text) }));
  }
  const doc = new Document({
    creator: "PRIME Reader",
    title: `Notes: ${docTitle(input.fileName)}`,
    ...(dark ? { background: { color: "000000" } } : {}),
    sections: [{ children }],
  });
  return Packer.toBlob(doc);
}
