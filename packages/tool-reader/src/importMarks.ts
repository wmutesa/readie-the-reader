// The marks a PDF carries inside itself (its own highlights, underlines, strike-throughs and ink) become
// Readie marks, once per file. The page is then drawn without them, so the eraser can clear them like any
// other mark, and the text and the page's quality are untouched.
import { trimRange, type MarkupAnnotation, type PageText, type PdfDocument, type PdfTextItem } from "@readie/pdf";
import type { ColorTone, Database, DrawingRecord, HighlightColor, HighlightRecord, ReadieSchema } from "@readie/storage";
import { HIGHLIGHT_COLORS } from "./colors";
import { guardWrite } from "./storageFull";
import { STROKE_WIDTH } from "./tools";

type TextOfPage = PageText & { items: PdfTextItem[] };
export interface PageMarkup {
  number: number;
  /** The visible area in PDF user space: [left, bottom, right, top]. */
  view: [number, number, number, number];
  text: TextOfPage;
}

/** Characters of context kept with a mark, for finding it again. */
const CONTEXT = 30;

/** The palette colour closest to the PDF's own colour (a PDF's colours are rarely exact). */
export function nearestColor(rgb: [number, number, number] | null): HighlightColor {
  if (!rgb) return "yellow";
  let best: HighlightColor = "yellow";
  let bestDistance = Infinity;
  for (const [name, hex] of Object.entries(HIGHLIGHT_COLORS) as [HighlightColor, string][]) {
    if (name === "white") continue;
    const n = parseInt(hex.slice(1), 16);
    const distance = ((n >> 16) & 255) - rgb[0];
    const d = distance * distance + ((((n >> 8) & 255) - rgb[1]) ** 2) + (((n & 255) - rgb[2]) ** 2);
    if (d < bestDistance) {
      best = name;
      bestDistance = d;
    }
  }
  return best;
}

/**
 * The characters a text box (one line of a mark: four corners, PDF user space) covers: from the first
 * character under it to the last, trimmed to the box's edges inside the first and last text item.
 */
export function rangeForQuad(quad: number[], text: TextOfPage): { start: number; end: number } | null {
  const at = (i: number) => quad[i] ?? 0;
  const xs = [at(0), at(2), at(4), at(6)];
  const ys = [at(1), at(3), at(5), at(7)];
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const height = maxY - minY;
  if (height <= 0 || maxX <= minX) return null;
  let start = -1;
  let end = -1;
  for (const span of text.spans) {
    const item = text.items[span.item];
    if (!item || item.str.length === 0 || item.width <= 0) continue;
    const x = item.transform[4] ?? 0;
    const baseline = item.transform[5] ?? 0;
    const size = item.height || height;
    // The item's box: a little below the baseline (descenders) to the ascent.
    const bottom = baseline - 0.2 * size;
    const top = baseline + 0.8 * size;
    const left = x;
    const right = x + item.width;
    const overlapY = Math.min(top, maxY) - Math.max(bottom, minY);
    if (overlapY < 0.5 * Math.min(size, height)) continue;
    if (Math.min(right, maxX) - Math.max(left, minX) <= 0) continue;
    const length = span.end - span.start;
    let from = span.start;
    let to = span.end;
    if (minX > left) from = span.start + Math.min(length, Math.max(0, Math.floor(((minX - left) / item.width) * length)));
    if (maxX < right) to = span.start + Math.min(length, Math.max(0, Math.ceil(((maxX - left) / item.width) * length)));
    if (start < 0) start = from;
    end = to;
  }
  if (start < 0 || end <= start) return null;
  return { start, end };
}

/** Readie marks for one page's markup. Ink becomes a pen drawing; text marks become highlights, underlines or strike-throughs. */
export function recordsFromMarkup(
  markup: MarkupAnnotation[],
  page: PageMarkup,
  fileId: string,
  now: number,
): { highlights: HighlightRecord[]; drawings: DrawingRecord[] } {
  const highlights: HighlightRecord[] = [];
  const drawings: DrawingRecord[] = [];
  const tone: ColorTone = "light";
  const text = page.text.text;
  for (const mark of markup) {
    const color = nearestColor(mark.color);
    if (mark.subtype === "Ink") {
      for (const path of mark.inkPaths) {
        // Drawings are stored in PDF points from the page's top-left corner.
        const points: [number, number][] = [];
        for (let i = 0; i + 1 < path.length; i += 2) points.push([(path[i] ?? 0) - page.view[0], page.view[3] - (path[i + 1] ?? 0)]);
        if (points.length >= 2) {
          drawings.push({ id: crypto.randomUUID(), fileId, page: page.number, tool: "pen", color, tone, width: STROKE_WIDTH.pen, points, createdAt: now });
        }
      }
      continue;
    }
    const style = mark.subtype === "Highlight" ? "highlight" : mark.subtype === "StrikeOut" ? "strike" : "underline";
    for (const quad of mark.quads) {
      const range = rangeForQuad(quad, page.text);
      if (!range) continue;
      const trimmed = trimRange(text, range.start, range.end);
      if (trimmed.end <= trimmed.start) continue;
      highlights.push({
        id: crypto.randomUUID(),
        fileId,
        page: page.number,
        start: trimmed.start,
        end: trimmed.end,
        color,
        style,
        tone,
        quote: text.slice(trimmed.start, trimmed.end),
        prefix: text.slice(Math.max(0, trimmed.start - CONTEXT), trimmed.start),
        suffix: text.slice(trimmed.end, trimmed.end + CONTEXT),
        createdAt: now,
      });
    }
  }
  return { highlights, drawings };
}

/**
 * Imports the markup a PDF carries, once per file. Runs in the background after the document is shown.
 * Stops when `isCurrent` says the document is no longer open. Commits the marks and the completion
 * flag together, so interrupted imports leave no duplicate marks. Resolves true if marks were saved.
 */
export async function importPdfMarks(db: Database<ReadieSchema>, fileId: string, doc: PdfDocument, isCurrent: () => boolean = () => true): Promise<boolean> {
  if (await db.collection("markImports").get(fileId)) return false;
  const highlights: HighlightRecord[] = [];
  const drawings: DrawingRecord[] = [];
  for (let number = 1; number <= doc.numPages; number++) {
    if (!isCurrent()) return false;
    const page = await doc.getPage(number);
    const markup = await page.getMarkup();
    if (markup.length === 0) continue;
    const text = await page.getText();
    const marks = recordsFromMarkup(markup, { number, view: page.view, text }, fileId, Date.now());
    for (const mark of marks.highlights) highlights.push(mark);
    for (const mark of marks.drawings) drawings.push(mark);
  }
  let wrote = false;
  const saved = await guardWrite(() => db.transaction("rw", ["fileInfo", "markImports", "highlights", "drawings"], async () => {
    if (!isCurrent() || !(await db.collection("fileInfo").get(fileId)) || await db.collection("markImports").get(fileId)) return;
    for (const mark of highlights) await db.collection("highlights").put(mark);
    for (const mark of drawings) await db.collection("drawings").put(mark);
    await db.collection("markImports").put({ fileId, importedAt: Date.now() });
    wrote = highlights.length > 0 || drawings.length > 0;
  }));
  return saved && wrote;
}
