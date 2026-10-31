import type { HighlightRecord, NoteRecord, SummaryRecord } from "@prime/storage";
import { locationLabel } from "./format";

export interface ExportInput {
  fileName: string;
  notes: readonly NoteRecord[];
  highlights: readonly HighlightRecord[];
  summaries: readonly SummaryRecord[];
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** Indents every line after the first, so a multi-line note stays inside its list item. */
function indent(text: string): string {
  return text
    .trim()
    .split("\n")
    .map((line, i) => (i === 0 ? line : `  ${line}`))
    .join("\n");
}

function byPlace<T extends { page: number; start: number; createdAt: number }>(a: T, b: T): number {
  return a.page - b.page || a.start - b.start || a.createdAt - b.createdAt;
}

function scopeTitle(s: SummaryRecord): string {
  if (s.scope === "all") return "Whole document";
  if (s.scope === "page") return `Page ${s.fromPage}`;
  return `Pages ${s.fromPage}–${s.toPage}`;
}

export function exportFileName(fileName: string): string {
  const base = fileName.replace(/\.pdf$/i, "").trim() || "reader";
  return `${base}-notes.md`;
}

/** Everything the reader wrote or marked in one PDF, as a Markdown document. */
export function notesToMarkdown({ fileName, notes, highlights, summaries }: ExportInput): string {
  const title = fileName.replace(/\.pdf$/i, "").trim() || "Reader";
  const out: string[] = [`# Notes: ${title}`, ""];

  const writtenSummaries = summaries.filter((s) => s.text.trim() !== "").sort((a, b) => a.fromPage - b.fromPage);
  if (writtenSummaries.length > 0) {
    out.push("## Summaries", "");
    for (const s of writtenSummaries) out.push(`### ${scopeTitle(s)}`, "", s.text.trim(), "");
  }

  const plainNotes = notes.filter((n) => n.kind === "note").sort(byPlace);
  if (plainNotes.length > 0) {
    out.push("## Notes", "");
    for (const n of plainNotes) {
      out.push(`- **${locationLabel(n.page, n.line)}**${n.quote ? ` — “${oneLine(n.quote)}”` : ""}`);
      if (n.text.trim()) out.push("", `  ${indent(n.text)}`);
      out.push("");
    }
  }

  const comments = notes.filter((n) => n.kind === "comment").sort(byPlace);
  if (comments.length > 0) {
    out.push("## Comments", "");
    for (const c of comments) {
      out.push(`- **${locationLabel(c.page, c.line)}**${c.resolved ? " (resolved)" : ""} — “${oneLine(c.quote)}”`);
      if (c.text.trim()) out.push("", `  ${indent(c.text)}`);
      for (const r of [...c.replies].sort((a, b) => a.createdAt - b.createdAt)) {
        out.push("", `  - Reply: ${indent(r.text)}`);
      }
      out.push("");
    }
  }

  const marks = [...highlights].sort(byPlace);
  if (marks.length > 0) {
    out.push("## Highlights", "");
    for (const h of marks) out.push(`- p.${h.page} (${h.color}) — “${oneLine(h.quote)}”`);
    out.push("");
  }

  if (out.length === 2) out.push("Nothing saved yet.", "");
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}
