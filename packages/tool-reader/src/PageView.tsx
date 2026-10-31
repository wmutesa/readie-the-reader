import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { resolveAnchor, type ScreenBox } from "@prime/pdf";
import type { HighlightColor, HighlightRecord, NoteRecord } from "@prime/storage";
import { HIGHLIGHT_COLORS } from "./colors";
import { MarginComments, type CommentActions, type MarginEntry } from "./CommentCards";
import type { Match } from "./search";
import { rectsForRange, TEXT_LAYER_CLASS } from "./selection";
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
  highlights: (Box & { color: HighlightColor })[];
  marks: (Box & { kind: NoteRecord["kind"]; resolved: boolean })[];
  matches: (Box & { current: boolean })[];
  margin: MarginEntry[];
}

const EMPTY: Painted = { highlights: [], marks: [], matches: [], margin: [] };

/** Room kept beside each page for margin comments: a gap plus the card column. */
export const MARGIN_SPACE = 24 + 248;

export interface PageViewProps {
  loaded: LoadedPage;
  number: number;
  scale: number;
  highlights: HighlightRecord[];
  notes: NoteRecord[];
  matches: Match[];
  currentMatch: Match | null;
  comments: CommentActions;
  /** Leave room beside the page for comment cards. */
  reserveMargin: boolean;
}

export function PageView({ loaded, number, scale, highlights, notes, matches, currentMatch, comments, reserveMargin }: PageViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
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
    const layer = pageEl?.querySelector<HTMLElement>(`.${TEXT_LAYER_CLASS}`);
    if (!pageEl || !layer) return;
    const origin = pageEl.getBoundingClientRect();
    const rel = (r: DOMRect) => ({ left: r.left - origin.left, top: r.top - origin.top, width: r.width, height: r.height });

    const next: Painted = { highlights: [], marks: [], matches: [], margin: [] };
    for (const h of highlights) {
      const where = resolveAnchor(text.text, h);
      if (!where) continue;
      rectsForRange(layer, where.start, where.end).forEach((r, i) =>
        next.highlights.push({ key: `${h.id}-${i}`, color: h.color, ...rel(r) }),
      );
    }
    for (const n of notes) {
      const where = n.quote ? resolveAnchor(text.text, n) : null;
      const rects = where ? rectsForRange(layer, where.start, where.end).map(rel) : [];
      rects.forEach((r, i) => next.marks.push({ key: `${n.id}-${i}`, kind: n.kind, resolved: n.resolved, ...r }));
      if (n.kind === "comment") {
        const first = rects[0];
        next.margin.push({
          note: n,
          top: first ? first.top : 0,
          anchor: first ? { right: first.left + first.width, mid: first.top + first.height / 2 } : null,
        });
      }
    }
    matches.forEach((m, i) => {
      const current = currentMatch !== null && m.start === currentMatch.start && m.page === currentMatch.page;
      rectsForRange(layer, m.start, m.end).forEach((r, j) => next.matches.push({ key: `m${i}-${j}`, current, ...rel(r) }));
    });
    setPainted(next);
  }, [highlights, notes, matches, currentMatch, text, boxes, scale, spanStyles]);

  return (
    <div className="rd-sheet" style={{ width: width + (reserveMargin ? MARGIN_SPACE : 0), height }}>
      <div className="rd-page" data-page={number} ref={pageRef} style={{ width, height }}>
        <canvas ref={canvasRef} className="rd-canvas" aria-hidden="true" />
        <div className="rd-highlights" aria-hidden="true">
          {painted.highlights.map((p) => (
            <div key={p.key} className="rd-highlight" style={{ left: p.left, top: p.top, width: p.width, height: p.height, background: HIGHLIGHT_COLORS[p.color] }} />
          ))}
          {painted.marks.map((p) => (
            <div key={p.key} className={`rd-mark rd-mark--${p.kind}${p.resolved ? " rd-mark--resolved" : ""}`} style={{ left: p.left, top: p.top, width: p.width, height: p.height }} />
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
        <div className={TEXT_LAYER_CLASS}>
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
      <MarginComments entries={painted.margin} pageWidth={width} actions={comments} />
    </div>
  );
}
