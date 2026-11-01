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

/** The same notes as plain text (no Markdown marks), for any text editor. */
export function notesToText(input: ExportInput): string {
  return notesToMarkdown(input)
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/^- /gm, "• ");
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The same notes as an HTML document: opens in a browser, Word, Pages or Google Docs. */
export function notesToHtml(input: ExportInput): string {
  const body = notesToMarkdown(input)
    .split("\n")
    .map((line) => {
      const h = /^(#{1,6})\s+(.*)$/.exec(line);
      if (h) return `<h${h[1]!.length}>${escapeHtml(h[2]!)}</h${h[1]!.length}>`;
      if (line.startsWith("- ")) return `<li>${escapeHtml(line.slice(2)).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")}</li>`;
      if (line.trim().startsWith("- Reply:")) return `<li class="reply">${escapeHtml(line.trim().slice(2))}</li>`;
      if (line.trim() === "") return "";
      return `<p>${escapeHtml(line.trim())}</p>`;
    })
    .join("\n");
  const title = escapeHtml(input.fileName.replace(/\.pdf$/i, "") || "Notes");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Notes: ${title}</title>
<style>body{font:16px/1.6 Georgia,"Times New Roman",serif;max-width:720px;margin:48px auto;padding:0 24px;color:#1d1d1f}
h1{font-size:28px}h2{font-size:20px;margin-top:32px;border-bottom:1px solid #ddd;padding-bottom:4px}h3{font-size:16px}
li{margin:6px 0}li.reply{list-style:none;color:#555}</style></head>
<body>
${body.replace(/(<li[\s\S]*?<\/li>\n?)+/g, (m) => `<ul>\n${m}</ul>\n`)}
</body></html>
`;
}
