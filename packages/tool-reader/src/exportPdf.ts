// "PDF with my annotations": the original PDF with highlights, underlines, strike-throughs, pen and
// marker strokes drawn into its pages, numbered note markers, and an appendix with the notes, the
// summaries and a list of marks. Made in the browser with pdf-lib; nothing leaves the device.
import { BlendMode, LineCapStyle, PDFDocument, rgb, StandardFonts, type RGB } from "pdf-lib";
import { resolveAnchor } from "@prime/pdf";
import type { DrawingRecord, HighlightRecord, NoteRecord, SummaryRecord } from "@prime/storage";
import { fillColor, INK_COLORS } from "./colors";
import { embedFonts, layoutBlocks, type Block } from "./convert";
import { locationLabel } from "./format";
import { pathFromPoints } from "./ink";
import { TEXT_FONT_STACKS, textFontOf } from "./textFonts";
import type { LoadedPage } from "./types";

/** Width of text in a font stack at a size (in the browser: canvas measureText). */
export type Measure = (text: string, fontStack: string, size: number) => number;

/** A run of marked text in PDF user space: left and right edges, baseline and font size. */
export interface TextBox {
  x: number;
  right: number;
  baseline: number;
  fontSize: number;
}

let context: CanvasRenderingContext2D | null = null;
export const canvasMeasure: Measure = (text, fontStack, size) => {
  context ??= document.createElement("canvas").getContext("2d");
  if (!context) return text.length * size * 0.5;
  context.font = `${size}px ${fontStack}`;
  return context.measureText(text).width;
};

/**
 * Where the characters [start, end) of a page sit, in PDF coordinates. Positions inside a run of text
 * come from the same metric-compatible fonts the text layer uses, so they match what was selected.
 */
export function textBoxes(page: LoadedPage, start: number, end: number, measure: Measure): TextBox[] {
  const boxes: TextBox[] = [];
  for (const span of page.text.spans) {
    const from = Math.max(start, span.start);
    const to = Math.min(end, span.end);
    if (to <= from) continue;
    const item = page.text.items[span.item];
    if (!item) continue;
    const [, , c, d, e, f] = item.transform as [number, number, number, number, number, number];
    const fontSize = Math.hypot(c, d);
    const stack = TEXT_FONT_STACKS[textFontOf(item.fontFamily)];
    const str = page.text.text.slice(span.start, span.end);
    const full = measure(str, stack, fontSize) || 1;
    const at = (n: number) => e + (item.width * measure(str.slice(0, n), stack, fontSize)) / full;
    boxes.push({ x: at(from - span.start), right: at(to - span.start), baseline: f, fontSize });
  }
  return boxes;
}

const hex = (h: string): RGB => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const byPlace = <T extends { page: number; start: number; createdAt: number }>(a: T, b: T) => a.page - b.page || a.start - b.start || a.createdAt - b.createdAt;

export interface AnnotatedInput {
  data: ArrayBuffer;
  name: string;
  pages: LoadedPage[];
  highlights: HighlightRecord[];
  drawings: DrawingRecord[];
  notes: NoteRecord[];
  summaries: SummaryRecord[];
  measure?: Measure;
}

export async function annotatedPdf({ data, name, pages, highlights, drawings, notes, summaries, measure = canvasMeasure }: AnnotatedInput): Promise<Uint8Array> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(data, { updateMetadata: false });
  } catch {
    throw new Error("This PDF is protected or damaged, so annotations cannot be added to it. Download the original or your notes instead.");
  }
  const pdfPages = doc.getPages();
  const badgeFont = await doc.embedFont(StandardFonts.HelveticaBold);

  // ---- marks: highlights under the ink (multiply), lines over it
  for (const h of highlights) {
    const page = pages[h.page - 1];
    const target = pdfPages[h.page - 1];
    const where = page ? resolveAnchor(page.text.text, h) : null;
    if (!page || !target || !where) continue;
    for (const box of textBoxes(page, where.start, where.end, measure)) {
      const width = box.right - box.x;
      const style = h.style ?? "highlight";
      if (style === "highlight") {
        target.drawRectangle({
          x: box.x, y: box.baseline - 0.212 * box.fontSize, width, height: 1.117 * box.fontSize,
          color: hex(fillColor(h.color, h.tone)), blendMode: BlendMode.Multiply,
        });
      } else {
        const y = style === "strike" ? box.baseline + 0.27 * box.fontSize : box.baseline - 0.1 * box.fontSize;
        target.drawLine({ start: { x: box.x, y }, end: { x: box.right, y }, thickness: Math.max(0.6, 0.065 * box.fontSize), color: hex(INK_COLORS[h.color]) });
      }
    }
  }

  // ---- pen and marker strokes (stored from the page's top-left, in points)
  for (const d of drawings) {
    const page = pages[d.page - 1];
    const target = pdfPages[d.page - 1];
    if (!page || !target || d.points.length === 0) continue;
    const [left, , , top] = page.page.view;
    target.drawSvgPath(pathFromPoints(d.points), {
      x: left,
      y: top,
      borderColor: hex(d.tool === "pen" ? INK_COLORS[d.color] : fillColor(d.color, d.tone)),
      borderWidth: d.width,
      borderLineCap: LineCapStyle.Round,
      blendMode: d.tool === "marker" ? BlendMode.Multiply : BlendMode.Normal,
    });
  }

  // ---- numbered markers beside noted text, matching the appendix
  const ordered = [...notes].sort(byPlace);
  ordered.forEach((n, i) => {
    const page = pages[n.page - 1];
    const target = pdfPages[n.page - 1];
    if (!page || !target) return;
    const where = n.quote ? resolveAnchor(page.text.text, n) : null;
    const first = where ? textBoxes(page, where.start, where.end, measure)[0] : undefined;
    const [left, , , top] = page.page.view;
    const x = first ? Math.max(left + 8, first.x - 11) : left + 18;
    const y = first ? first.baseline + 0.35 * first.fontSize : top - 18;
    target.drawCircle({ x, y, size: 6.5, color: hex("#FFD60A"), borderColor: hex("#B8860B"), borderWidth: 0.6 });
    const label = String(i + 1);
    const size = label.length > 1 ? 6 : 7;
    target.drawText(label, { x: x - badgeFont.widthOfTextAtSize(label, size) / 2, y: y - size * 0.35, size, font: badgeFont, color: hex("#3a2a00") });
  });

  // ---- appendix
  const blocks: Block[] = [];
  const written = summaries.filter((s) => s.text.trim()).sort((a, b) => a.fromPage - b.fromPage);
  if (written.length) {
    blocks.push({ kind: "heading", level: 2, text: "Summaries" });
    for (const s of written) {
      const scope = s.scope === "all" ? "Whole document" : s.fromPage === s.toPage ? `Page ${s.fromPage}` : `Pages ${s.fromPage}–${s.toPage}`;
      blocks.push({ kind: "heading", level: 4, text: scope }, { kind: "paragraph", text: s.text.trim() });
    }
  }
  if (ordered.length) {
    blocks.push({ kind: "heading", level: 2, text: "Notes" });
    ordered.forEach((n, i) => {
      blocks.push({ kind: "heading", level: 4, text: `${i + 1}.  ${locationLabel(n.page, n.line)}` });
      if (n.quote) blocks.push({ kind: "quote", text: `“${n.quote.replace(/\s+/g, " ")}”` });
      if (n.text.trim()) blocks.push({ kind: "paragraph", text: n.text.trim() });
      for (const r of n.replies) blocks.push({ kind: "item", marker: "–", text: `Reply: ${r.text}` });
    });
  }
  const marks = [...highlights].sort(byPlace);
  if (marks.length) {
    blocks.push({ kind: "heading", level: 2, text: "Marked passages" });
    for (const h of marks) {
      const style = h.style === "underline" ? "underlined" : h.style === "strike" ? "struck through" : "highlighted";
      blocks.push({ kind: "item", marker: "•", text: `p.${h.page} (${style}, ${h.color}) — “${h.quote.replace(/\s+/g, " ")}”` });
    }
  }
  if (blocks.length) {
    const fonts = await embedFonts(doc);
    layoutBlocks(doc, fonts, blocks, { title: "Notes and annotations", subtitle: `${name} · exported from PRIME Reader on ${new Date().toLocaleDateString(undefined, { dateStyle: "long" })}` });
  }
  doc.setProducer("PRIME Reader");
  return doc.save();
}
