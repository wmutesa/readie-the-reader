// "PDF with my annotations": the original PDF with highlights, underlines, strike-throughs, pen and
// marker strokes drawn into its pages, and an appendix with the notes document, the summaries and a
// list of marks. Made in the browser with pdf-lib; nothing leaves the device.
import { BlendMode, LineCapStyle, PDFArray, PDFDict, PDFDocument, PDFName, PDFObject, PDFPage, rgb, type RGB } from "pdf-lib";
import { resolveAnchor } from "@readie/pdf";
import type { DrawingRecord, HighlightRecord, SummaryRecord } from "@readie/storage";
import { darkModeColor, fillColor, INK_COLORS } from "./colors";
import { embedFonts, invertPages, layoutBlocks, type Block } from "./convert";
import { notesBlocks } from "./notesDoc";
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

export interface AnnotatedInput {
  data: ArrayBuffer;
  name: string;
  pages: LoadedPage[];
  highlights: HighlightRecord[];
  drawings: DrawingRecord[];
  /** The notes document. */
  notebook: string;
  summaries: SummaryRecord[];
  measure?: Measure;
  /** Download as the reader shows it in dark mode: black pages, white text, white ink. */
  dark?: boolean;
}

const MARKUP = new Set(["/Highlight", "/Underline", "/StrikeOut", "/Squiggly", "/Ink"]);

/** Removes the markup annotations a page carries (they are drawn from Readie's marks instead). */
function stripMarkupAnnotations(doc: PDFDocument, page: PDFPage) {
  const raw = page.node.get(PDFName.of("Annots"));
  if (!raw) return; // most pages have no annotations at all
  const annots = doc.context.lookup(raw);
  if (!(annots instanceof PDFArray)) return;
  const kept: PDFObject[] = [];
  let removed = false;
  for (let i = 0; i < annots.size(); i++) {
    const entry = annots.get(i);
    const dict = doc.context.lookup(entry);
    const subtype = dict instanceof PDFDict ? dict.get(PDFName.of("Subtype")) : undefined;
    if (subtype instanceof PDFName && MARKUP.has(subtype.toString())) removed = true;
    else if (entry) kept.push(entry);
  }
  if (removed) page.node.set(PDFName.of("Annots"), doc.context.obj(kept));
}

export async function annotatedPdf({ data, name, pages, highlights, drawings, notebook, summaries, measure = canvasMeasure, dark = false }: AnnotatedInput): Promise<Uint8Array> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(data, { updateMetadata: false });
  } catch {
    throw new Error("This PDF is protected or damaged, so annotations cannot be added to it. Download the original or your notes instead.");
  }
  const pdfPages = doc.getPages();
  const originalCount = pdfPages.length;
  // The PDF's own highlights and ink are Readie marks now (see importMarks): take them out of the copy, so
  // an erased mark does not come back in the download and marks are not drawn twice.
  for (const page of pdfPages) stripMarkupAnnotations(doc, page);
  // In dark mode the pages are inverted first; marks then go on top in their dark-mode colors.
  // Highlights use "screen" on black paper, the dark-mode twin of "multiply" on white.
  if (dark) invertPages(doc);
  const tone = (h: string) => (dark ? darkModeColor(h) : h);
  const under = dark ? BlendMode.Screen : BlendMode.Multiply;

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
          color: hex(tone(fillColor(h.color, h.tone))), blendMode: under,
        });
      } else {
        const y = style === "strike" ? box.baseline + 0.27 * box.fontSize : box.baseline - 0.1 * box.fontSize;
        target.drawLine({ start: { x: box.x, y }, end: { x: box.right, y }, thickness: Math.max(0.6, 0.065 * box.fontSize), color: hex(tone(INK_COLORS[h.color])) });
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
      borderColor: hex(tone(d.tool === "pen" ? INK_COLORS[d.color] : fillColor(d.color, d.tone))),
      borderWidth: d.width,
      borderLineCap: LineCapStyle.Round,
      blendMode: d.tool === "marker" ? under : BlendMode.Normal,
    });
  }

  // ---- appendix: the notes document, summaries and marked passages
  const blocks: Block[] = notesBlocks({ fileName: name, notebook, highlights, summaries });
  if (blocks.length) {
    const fonts = await embedFonts(doc);
    await layoutBlocks(doc, fonts, blocks, { title: "Notes and annotations", subtitle: `${name} · exported from Readie on ${new Date().toLocaleDateString(undefined, { dateStyle: "long" })}` });
    if (dark) invertPages(doc, originalCount);
  }
  doc.setProducer("Readie");
  return doc.save();
}
