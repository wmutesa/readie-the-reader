import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { resolveAnchor, type ScreenBox } from "@prime/pdf";
import type { HighlightColor, HighlightRecord, NoteRecord } from "@prime/storage";
import { HIGHLIGHT_COLORS } from "./colors";
import type { Match } from "./search";
import { rectsForRange, TEXT_LAYER_CLASS } from "./selection";
import { END_OF_CONTENT_CLASS } from "./selectionHelper";
import { scaleXFor, TEXT_FONT_STACKS, textFontOf, useTextFontsVersion } from "./textFonts";
import type { LoadedPage } from "./types";

interface Box {
  key: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Painted {
  highlights: (Box & { color: HighlightColor; id: string })[];
  marks: Box[];
  matches: (Box & { current: boolean })[];
}

const EMPTY: Painted = { highlights: [], marks: [], matches: [] };

export interface PageViewProps {
  loaded: LoadedPage;
  number: number;
  scale: number;
  highlights: HighlightRecord[];
  notes: NoteRecord[];
  matches: Match[];
  currentMatch: Match | null;
  /** The highlight the reader clicked, drawn with a ring. */
  activeHighlightId: string | null;
}

/**
 * One PDF page. Layers, bottom to top:
 *   1. white paper
 *   2. highlights, notes and search matches (the "ink" goes on top of them, like a real highlighter)
 *   3. the page itself, drawn at the screen's full sharpness and blended with "multiply", so
 *      black text stays black over a highlight instead of being painted over
 *   4. invisible text for selecting (its selection tint is blended the same way)
 */
export function PageView({ loaded, number, scale, highlights, notes, matches, currentMatch, activeHighlightId }: PageViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const [painted, setPainted] = useState<Painted>(EMPTY);
  // Pages far from the window are not drawn, so a long PDF stays light.
  const [near, setNear] = useState(typeof IntersectionObserver === "undefined");

  const { page, text } = loaded;
  const boxes: ScreenBox[] = useMemo(() => page.layout(text.items, scale), [page, text, scale]);
  const width = page.width * scale;
  const height = page.height * scale;
  const fontsVersion = useTextFontsVersion();

  // Where and how each piece of text is drawn. Measured again when a font finishes loading.
  const spanStyles = useMemo(
    () =>
      text.spans.map((span): CSSProperties | null => {
        void fontsVersion; // measurements change when a text font finishes loading
        const box = boxes[span.item];
        const item = text.items[span.item];
        if (!box || !item) return null;
        const fontStack = TEXT_FONT_STACKS[textFontOf(item.fontFamily)];
        const str = text.text.slice(span.start, span.end);
        return {
          left: box.left,
          top: box.top,
          fontSize: box.fontSize,
          fontFamily: fontStack,
          transform: `scaleX(${scaleXFor(str, box.fontSize, box.width, fontStack)})`,
        };
      }),
    [text, boxes, fontsVersion],
  );

  useEffect(() => {
    const el = pageRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setNear(entry?.isIntersecting ?? false), { rootMargin: "900px 0px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // The "end of content" block for steadier selection (see selectionHelper.ts). Created outside
  // React because the helper moves it between the text spans while the reader drags.
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    const end = document.createElement("div");
    end.className = END_OF_CONTENT_CLASS;
    layer.append(end);
    return () => end.remove();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!near) {
      // Free the memory of a page that scrolled far away.
      canvas.width = 0;
      canvas.height = 0;
      return;
    }
    const handle = page.render(canvas, scale);
    // Drawing again on the same canvas is only allowed after the old drawing is cancelled.
    handle.done.catch(() => undefined);
    return () => handle.cancel();
  }, [page, scale, near]);

  // Work out where everything goes from the stored offsets. Done after layout so the spans exist.
  useLayoutEffect(() => {
    const pageEl = pageRef.current;
    const layer = layerRef.current;
    if (!pageEl || !layer) return;
    const origin = pageEl.getBoundingClientRect();
    const rel = (r: DOMRect) => ({ left: r.left - origin.left, top: r.top - origin.top, width: r.width, height: r.height });

    const next: Painted = { highlights: [], marks: [], matches: [] };
    for (const h of highlights) {
      const where = resolveAnchor(text.text, h);
      if (!where) continue;
      rectsForRange(layer, where.start, where.end).forEach((r, i) =>
        next.highlights.push({ key: `${h.id}-${i}`, id: h.id, color: h.color, ...rel(r) }),
      );
    }
    for (const n of notes) {
      const where = n.quote ? resolveAnchor(text.text, n) : null;
      if (!where) continue;
      rectsForRange(layer, where.start, where.end).forEach((r, i) => next.marks.push({ key: `${n.id}-${i}`, ...rel(r) }));
    }
    matches.forEach((m, i) => {
      const current = currentMatch !== null && m.start === currentMatch.start && m.page === currentMatch.page;
      rectsForRange(layer, m.start, m.end).forEach((r, j) => next.matches.push({ key: `m${i}-${j}`, current, ...rel(r) }));
    });
    setPainted(next);
  }, [highlights, notes, matches, currentMatch, text, boxes, scale, spanStyles]);

  return (
    <div className="rd-sheet" style={{ width, height }}>
      <div className="rd-page" data-page={number} ref={pageRef} style={{ width, height }}>
        <div className="rd-under" aria-hidden="true">
          {painted.highlights.map((p) => (
            <div
              key={p.key}
              className={p.id === activeHighlightId ? "rd-highlight rd-highlight--active" : "rd-highlight"}
              style={{ left: p.left, top: p.top, width: p.width, height: p.height, background: HIGHLIGHT_COLORS[p.color] }}
            />
          ))}
          {painted.marks.map((p) => (
            <div key={p.key} className="rd-mark" style={{ left: p.left, top: p.top, width: p.width, height: p.height }} />
          ))}
          {painted.matches.map((p) => (
            <div
              key={p.key}
              className={p.current ? "rd-match rd-match--current" : "rd-match"}
              data-current-match={p.current ? "true" : undefined}
              style={{ left: p.left, top: p.top, width: p.width, height: p.height }}
            />
          ))}
        </div>
        <canvas ref={canvasRef} className="rd-canvas" aria-hidden="true" />
        <div className={TEXT_LAYER_CLASS} ref={layerRef}>
          {text.spans.map((span, i) => {
            const style = spanStyles[i];
            if (!style) return null;
            return (
              <span key={span.start} data-start={span.start} data-end={span.end} style={style}>
                {text.text.slice(span.start, span.end)}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
