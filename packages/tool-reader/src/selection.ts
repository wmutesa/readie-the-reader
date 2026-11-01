// Turns a browser text selection in the Reader into exact page offsets.
// Each page has a text layer made of <span data-start data-end> elements, one per PDF text
// item. Their data-start/data-end are the same offsets as @prime/pdf's page text, so a point
// in a span maps straight to a character position on the page.

export const TEXT_LAYER_CLASS = "rd-textlayer";

export interface SelectedPiece {
  page: number;
  start: number;
  end: number;
}

interface SpanRef {
  el: HTMLElement;
  start: number;
  end: number;
}

function spansOf(layer: HTMLElement): SpanRef[] {
  return Array.from(layer.querySelectorAll<HTMLElement>("[data-start]")).map((el) => ({
    el,
    start: Number(el.dataset.start),
    end: Number(el.dataset.end),
  }));
}

/** Page offset for one end of a selection that sits inside (or next to) a text layer. */
function offsetAt(spans: SpanRef[], node: Node, offset: number, isEnd: boolean): number {
  // Inside a span's text: exact character position.
  const owner = (node.nodeType === Node.TEXT_NODE ? node.parentElement : node instanceof HTMLElement ? node : null)?.closest<HTMLElement>("[data-start]");
  const inside = owner ? spans.find((s) => s.el === owner) : undefined;
  if (inside) {
    if (node.nodeType === Node.TEXT_NODE) {
      return inside.start + Math.min(offset, inside.end - inside.start);
    }
    // The span element itself: offset counts its child nodes (0 = before, 1 = after its text).
    return offset === 0 ? inside.start : inside.end;
  }

  // Between spans (or on the layer itself): snap to the nearest span boundary.
  let before: SpanRef | undefined;
  let after: SpanRef | undefined;
  for (const span of spans) {
    const probe = document.createRange();
    probe.selectNodeContents(span.el);
    const where = probe.comparePoint(node, offset);
    if (where === 1) before = span;
    if (where === -1 && !after) after = span;
  }
  if (isEnd) return before?.end ?? spans[0]?.start ?? 0;
  return after?.start ?? spans[spans.length - 1]?.end ?? 0;
}

/**
 * Reads the current selection inside `root` and returns one piece per page it crosses.
 * Pieces are not trimmed; the caller trims them against the page text.
 */
export function selectionToPieces(root: HTMLElement, selection: Selection): SelectedPiece[] {
  const pieces: SelectedPiece[] = [];
  if (selection.rangeCount === 0 || selection.isCollapsed) return pieces;

  const range = selection.getRangeAt(0);
  const layers = Array.from(root.querySelectorAll<HTMLElement>(`.${TEXT_LAYER_CLASS}`));

  for (const layer of layers) {
    if (!range.intersectsNode(layer)) continue;
    const spans = spansOf(layer);
    if (spans.length === 0) continue;

    const startsHere = layer.contains(range.startContainer);
    const endsHere = layer.contains(range.endContainer);
    const first = spans[0];
    const last = spans[spans.length - 1];
    if (!first || !last) continue;
    const start = startsHere ? offsetAt(spans, range.startContainer, range.startOffset, false) : first.start;
    const end = endsHere ? offsetAt(spans, range.endContainer, range.endOffset, true) : last.end;
    const page = Number(layer.closest<HTMLElement>("[data-page]")?.dataset.page);
    if (end > start && Number.isFinite(page)) pieces.push({ page, start, end });
  }
  return pieces;
}

/** Client rectangles that cover [start, end) of one text layer (used to paint highlights). */
export function rectsForRange(layer: HTMLElement, start: number, end: number): DOMRect[] {
  return rectsWithSpans(layer, start, end).map((r) => r.rect);
}

/** Like rectsForRange, and also says which text span (by its start offset) each rectangle is in. */
export function rectsWithSpans(layer: HTMLElement, start: number, end: number): { rect: DOMRect; spanStart: number }[] {
  const rects: { rect: DOMRect; spanStart: number }[] = [];
  for (const span of spansOf(layer)) {
    const from = Math.max(start, span.start);
    const to = Math.min(end, span.end);
    if (to <= from) continue;
    const textNode = span.el.firstChild;
    if (!textNode || textNode.nodeType !== Node.TEXT_NODE) continue;
    const range = document.createRange();
    range.setStart(textNode, from - span.start);
    range.setEnd(textNode, to - span.start);
    for (const rect of Array.from(range.getClientRects())) rects.push({ rect, spanStart: span.start });
  }
  return rects;
}

/** The page and character offset under a screen point, or null when the point is not on text. */
export function offsetFromPoint(root: HTMLElement, x: number, y: number): { page: number; offset: number } | null {
  const doc = root.ownerDocument as Document & {
    caretPositionFromPoint?(x: number, y: number): { offsetNode: Node; offset: number } | null;
    caretRangeFromPoint?(x: number, y: number): Range | null;
  };
  let node: Node | null = null;
  let offset = 0;
  const position = doc.caretPositionFromPoint?.(x, y);
  if (position) {
    node = position.offsetNode;
    offset = position.offset;
  } else {
    const range = doc.caretRangeFromPoint?.(x, y);
    if (range) {
      node = range.startContainer;
      offset = range.startOffset;
    }
  }
  if (!node || node.nodeType !== Node.TEXT_NODE || !root.contains(node)) return null;
  const span = node.parentElement?.closest<HTMLElement>("[data-start]");
  const page = Number(span?.closest<HTMLElement>("[data-page]")?.dataset.page);
  if (!span || !Number.isFinite(page)) return null;
  return { page, offset: Number(span.dataset.start) + offset };
}
