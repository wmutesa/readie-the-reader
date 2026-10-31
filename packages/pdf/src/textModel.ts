// Pure text model for a PDF page. PDF.js gives text as "items" (runs of text with positions).
// We join them into one string per page and remember where each item starts and ends, so a
// selection in the page becomes a plain character range that survives zoom and reload.

export interface TextItemLike {
  str: string;
  /** True when PDF.js says a line ends after this item. */
  hasEOL?: boolean;
}

export interface TextSpan {
  /** Index of the item in the PDF.js text content list. */
  item: number;
  /** Character range of the item inside PageText.text (end is exclusive). */
  start: number;
  end: number;
}

export interface PageText {
  text: string;
  spans: TextSpan[];
}

/** Joins PDF.js text items into one page string. Line ends become "\n". */
export function buildPageText(items: readonly TextItemLike[]): PageText {
  let text = "";
  const spans: TextSpan[] = [];
  items.forEach((item, index) => {
    if (item.str.length > 0) {
      spans.push({ item: index, start: text.length, end: text.length + item.str.length });
      text += item.str;
    }
    if (item.hasEOL) text += "\n";
  });
  return { text, spans };
}

/** The item that contains a character offset (or the nearest one before it). */
export function spanAt(page: PageText, offset: number): TextSpan | undefined {
  let found: TextSpan | undefined;
  for (const span of page.spans) {
    if (span.start > offset) break;
    found = span;
  }
  return found;
}

/** Zero-based visual line of a character offset (counts "\n" before it). */
export function lineOf(text: string, offset: number): number {
  let line = 0;
  for (let i = 0; i < offset && i < text.length; i++) if (text[i] === "\n") line++;
  return line;
}

/** Shrinks a range so it starts and ends on visible characters (no spaces or line breaks). */
export function trimRange(text: string, start: number, end: number): { start: number; end: number } {
  let s = start;
  let e = end;
  while (s < e && /\s/.test(text[s] ?? "")) s++;
  while (e > s && /\s/.test(text[e - 1] ?? "")) e--;
  return { start: s, end: e };
}

/** What a highlight or note stores about its place in the page text. */
export interface TextAnchor {
  start: number;
  end: number;
  quote: string;
  prefix: string;
  suffix: string;
}

const CONTEXT_CHARS = 32;

export function makeAnchor(text: string, start: number, end: number): TextAnchor {
  return {
    start,
    end,
    quote: text.slice(start, end),
    prefix: text.slice(Math.max(0, start - CONTEXT_CHARS), start),
    suffix: text.slice(end, end + CONTEXT_CHARS),
  };
}

/**
 * Finds where an anchor is in the (possibly changed) page text.
 * Keeps the stored place when the quote is still there; otherwise picks the occurrence whose
 * surrounding text matches best. Returns null when the quote is gone.
 */
export function resolveAnchor(text: string, anchor: TextAnchor): { start: number; end: number } | null {
  if (anchor.quote.length === 0) return null;
  if (text.slice(anchor.start, anchor.end) === anchor.quote) {
    return { start: anchor.start, end: anchor.end };
  }
  let best: { start: number; end: number; score: number } | null = null;
  let from = 0;
  for (;;) {
    const at = text.indexOf(anchor.quote, from);
    if (at < 0) break;
    const prefixOk = text.slice(Math.max(0, at - anchor.prefix.length), at).endsWith(anchor.prefix);
    const suffixOk = text.slice(at + anchor.quote.length).startsWith(anchor.suffix);
    const score = (prefixOk ? 1 : 0) + (suffixOk ? 1 : 0);
    if (!best || score > best.score) best = { start: at, end: at + anchor.quote.length, score };
    from = at + 1;
  }
  return best ? { start: best.start, end: best.end } : null;
}
