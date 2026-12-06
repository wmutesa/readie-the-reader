import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { pageBox, resolveAnchor, stripsFor, TEXT_ASCENT, type PdfPage, type ScreenBox } from "@readie/pdf";
import type { ColorTone, DrawingRecord, HighlightColor, HighlightRecord, MarkupStyle, NoteRecord } from "@readie/storage";
import { fillColor, INK_COLORS } from "./colors";
import { densify, eraseFromStroke, pathFromPoints, thinPoints, touchesStroke, type Point } from "./ink";
import type { PassageMark } from "./research";
import type { Match } from "./search";
import { rectsForRange, rectsWithSpans, TEXT_LAYER_CLASS } from "./selection";
import { END_OF_CONTENT_CLASS } from "./selectionHelper";
import { scaleXFor, TEXT_FONT_STACKS, textFontOf, useTextFontsVersion } from "./textFonts";
import { isDrawingTool, STROKE_WIDTH, type Tool } from "./tools";
import type { LoadedPage } from "./types";

interface Box {
  key: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Painted {
  fills: (Box & { color: HighlightColor; tone?: ColorTone; fresh?: boolean })[];
  lines: (Box & { color: HighlightColor; style: MarkupStyle; fresh?: boolean })[];
  rings: Box[];
  marks: Box[];
  connections: (Box & Pick<PassageMark, "color" | "dashed" | "marker">)[];
  matches: (Box & { current: boolean })[];
}

const NO_BOXES: ScreenBox[] = [];
const EMPTY: Painted = { fills: [], lines: [], rings: [], marks: [], connections: [], matches: [] };

// Where the lines go, measured from each text run's baseline in units of its font size. Taken from
// the PDF's own geometry (not from browser text boxes, whose height differs between browsers):
// strike-through crosses the middle of lower-case letters, underline sits just below the baseline.
const STRIKE_ABOVE_BASELINE = 0.25;
const UNDERLINE_BELOW_BASELINE = 0.1;

export interface PageViewProps {
  loaded: LoadedPage;
  number: number;
  scale: number;
  highlights: HighlightRecord[];
  notes: NoteRecord[];
  passageMarks?: PassageMark[];
  drawings: DrawingRecord[];
  matches: Match[];
  currentMatch: Match | null;
  /** The mark the reader clicked, drawn with a ring. */
  activeHighlightId: string | null;
  tool: Tool;
  color: HighlightColor;
  tone: ColorTone;
  /** How far the eraser reaches, in PDF points. */
  eraserRadius: number;
  onStroke(page: number, points: Point[], tool: "pen" | "marker"): void;
  /** A stroke the eraser passed over, and what is left of it (zero or more pieces). */
  onEraseStroke(id: string, pieces: Point[][]): void;
  /** Marks (highlights, underlines, strike-throughs) the eraser touched. */
  onEraseMarks(ids: string[]): void;
}

function Stroke({ d, tool, color, tone, width }: { d: string; tool: DrawingRecord["tool"]; color: HighlightColor; tone?: ColorTone; width: number }) {
  return (
    <path
      d={d}
      fill="none"
      stroke={tool === "pen" ? INK_COLORS[color] : fillColor(color, tone)}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

/**
 * One PDF page. Layers, bottom to top:
 *   1. white paper
 *   2. under the ink: highlights, marker strokes, note marks, search matches
 *   3. the page itself, drawn at the screen's full sharpness and blended with "multiply", so black
 *      text stays black over a highlight or marker stroke
 *   4. over the ink: underline and strike-through lines, pen strokes
 *   5. invisible text for selecting
 *   6. while a drawing tool is on: a pad that takes the pen strokes (so drawing never selects text)
 */
export function PageView(props: PageViewProps) {
  const { loaded, number, scale: zoom, highlights, notes, passageMarks, drawings, matches, currentMatch, activeHighlightId, tool, color, tone, eraserRadius, onStroke, onEraseStroke, onEraseMarks } = props;
  const pageRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const [painted, setPainted] = useState<Painted>(EMPTY);
  const [live, setLive] = useState<Point[] | null>(null);
  const [eraserAt, setEraserAt] = useState<Point | null>(null);
  const erasing = useRef(false);
  // Strokes and marks already rubbed out during this drag (the new state arrives a moment later).
  const erased = useRef(new Set<string>());
  // Where each mark is on the page (page pixels), for the eraser.
  const markBoxes = useRef<{ id: string; left: number; top: number; width: number; height: number }[]>([]);
  // Pages far from the window are not drawn, so a long PDF stays light.
  const [near, setNear] = useState(typeof IntersectionObserver === "undefined");

  const { page, text } = loaded;
  // Only pages near the window get a text layer and marks: a long document stays light and smooth.
  const boxes: ScreenBox[] = useMemo(() => (near ? page.layout(text.items, zoom) : NO_BOXES), [page, text, zoom, near]);
  // Whole CSS pixels (see pageBox): the canvas maps one-to-one onto the screen, so pages stay sharp.
  const { width, height } = pageBox(page.width, page.height, zoom);
  // CSS pixels per PDF point at this exact size (a hair different from the zoom, after rounding).
  const scale = width / page.width;
  // The page is drawn in strips at full screen density (one strip for normal zooms, several when
  // zoomed far in), so it stays sharp at any zoom.
  const strips = useMemo(() => stripsFor(width, height, typeof window === "undefined" ? 1 : window.devicePixelRatio || 1), [width, height]);
  const fontsVersion = useTextFontsVersion();

  const spanStyles = useMemo(
    () =>
      !near ? [] : text.spans.map((span): CSSProperties | null => {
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
    [text, boxes, fontsVersion, near],
  );

  useEffect(() => {
    const el = pageRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    // Measured against the scrolling page area (not the window), so pages just out of sight count as near.
    const observer = new IntersectionObserver(([entry]) => setNear(entry?.isIntersecting ?? false), { root: el.closest(".rd-pages"), rootMargin: "1200px 0px" });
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

  // Work out where everything goes from the stored offsets. Done after layout so the spans exist.
  useLayoutEffect(() => {
    const pageEl = pageRef.current;
    const layer = layerRef.current;
    if (!pageEl || !layer) return;
    if (!near) {
      markBoxes.current = [];
      return;
    }
    const origin = pageEl.getBoundingClientRect();
    const rel = (r: DOMRect) => ({ left: r.left - origin.left, top: r.top - origin.top, width: r.width, height: r.height });

    // The page geometry of each text run: its baseline and font size, by the run's start offset.
    const runs = new Map<number, ScreenBox>();
    for (const span of text.spans) {
      const box = boxes[span.item];
      if (box) runs.set(span.start, box);
    }

    const next: Painted = { fills: [], lines: [], rings: [], marks: [], connections: [], matches: [] };
    const boxesForEraser: typeof markBoxes.current = [];
    for (const h of highlights) {
      const where = resolveAnchor(text.text, h);
      if (!where) continue;
      const style = h.style ?? "highlight";
      const fresh = Date.now() - h.createdAt < 1500;
      const pieces = rectsWithSpans(layer, where.start, where.end).map(({ rect, spanStart }) => ({ box: rel(rect), run: runs.get(spanStart) }));
      if (style === "highlight") {
        // A highlighter band: one smooth band per line, centred on the letters (from the line's own
        // baseline: 0.80 of the font size above, 0.22 below), joining the pieces of a line without gaps.
        const bands: { left: number; top: number; width: number; height: number }[] = [];
        for (const { box, run } of pieces) {
          boxesForEraser.push({ id: h.id, ...box });
          const fs = run?.fontSize ?? box.height;
          const baseline = run ? run.top + fs * TEXT_ASCENT : box.top + box.height * TEXT_ASCENT;
          const band = { left: box.left - 0.5, top: baseline - fs * 0.8, width: box.width + 1, height: fs * 1.02 };
          const last = bands[bands.length - 1];
          if (last && Math.abs(last.top - band.top) < fs * 0.35 && band.left - (last.left + last.width) < fs * 0.6 && band.left >= last.left - 1) {
            const right = Math.max(last.left + last.width, band.left + band.width);
            last.top = Math.min(last.top, band.top);
            last.height = Math.max(last.height, band.height);
            last.width = right - last.left;
          } else bands.push(band);
        }
        bands.forEach((band, i) => next.fills.push({ key: `${h.id}-${i}`, color: h.color, tone: h.tone, fresh, ...band }));
        continue;
      }
      pieces.forEach(({ box, run }, i) => {
        const key = `${h.id}-${i}`;
        boxesForEraser.push({ id: h.id, ...box });
        if (!run) next.fills.push({ key, color: h.color, tone: h.tone, fresh, ...box });
        else {
          const baseline = run.top + run.fontSize * TEXT_ASCENT;
          const thickness = Math.max(1, run.fontSize * 0.065);
          const y = style === "strike" ? baseline - run.fontSize * STRIKE_ABOVE_BASELINE : baseline + run.fontSize * UNDERLINE_BELOW_BASELINE;
          next.lines.push({ key, color: h.color, style, fresh, left: box.left, width: box.width, height: thickness, top: y - thickness / 2 });
        }
      });
    }
    for (const n of notes) {
      const where = n.quote ? resolveAnchor(text.text, n) : null;
      if (!where) continue;
      rectsForRange(layer, where.start, where.end).forEach((r, i) => next.marks.push({ key: `${n.id}-${i}`, ...rel(r) }));
    }
    for (const mark of passageMarks ?? []) {
      const where = resolveAnchor(text.text, mark);
      if (!where) continue;
      rectsForRange(layer, where.start, where.end).forEach((rect, index) => next.connections.push({
        key: `${mark.id}:${index}`, ...rel(rect), color: mark.color, dashed: mark.dashed, marker: index === 0 ? mark.marker : "",
      }));
    }

    matches.forEach((m, i) => {
      const current = currentMatch !== null && m.start === currentMatch.start && m.page === currentMatch.page;
      rectsForRange(layer, m.start, m.end).forEach((r, j) => next.matches.push({ key: `m${i}-${j}`, current, ...rel(r) }));
    });
    markBoxes.current = boxesForEraser;
    erased.current.clear();
    setPainted(next);
  }, [highlights, notes, passageMarks, matches, currentMatch, activeHighlightId, text, boxes, scale, spanStyles, near]);

  useEffect(() => {
    erased.current.clear();
  }, [drawings]);

  // ---------- pen, marker and eraser ----------
  const drawing = isDrawingTool(tool);
  const padActive = drawing || tool === "eraser";
  // With the highlighter, a drag that starts off the text draws a freehand highlighter stroke.
  const strokeTool: "pen" | "marker" | null = drawing ? (tool as "pen" | "marker") : tool === "highlight" ? "marker" : null;

  function toPoint(e: PointerEvent): Point {
    const r = pageRef.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / scale, (e.clientY - r.top) / scale];
  }
  /** Rubs out what lies under the eraser at a point: the touched part of strokes, and whole marks. */
  function eraseAt(p: Point) {
    for (const d of drawings) {
      if (erased.current.has(d.id) || !touchesStroke(p, d.points, d.width, eraserRadius)) continue;
      const dense = densify(d.points);
      const pieces = eraseFromStroke(dense, p, eraserRadius + d.width / 2);
      if (pieces.length === 1 && pieces[0]!.length === dense.length) continue;
      erased.current.add(d.id);
      onEraseStroke(d.id, pieces.map((piece) => thinPoints(piece)));
    }
    const reach = eraserRadius * scale;
    const [x, y] = [p[0] * scale, p[1] * scale];
    const marks = [
      ...new Set(
        markBoxes.current
          .filter((b) => !erased.current.has(b.id) && x >= b.left - reach && x <= b.left + b.width + reach && y >= b.top - reach && y <= b.top + b.height + reach)
          .map((b) => b.id),
      ),
    ];
    if (marks.length > 0) {
      marks.forEach((id) => erased.current.add(id));
      onEraseMarks(marks);
    }
  }
  function onPadDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
    if (drawing) setLive([toPoint(e)]);
    else {
      erasing.current = true;
      eraseAt(toPoint(e));
    }
  }
  function onPadMove(e: PointerEvent<HTMLDivElement>) {
    if (tool === "eraser") setEraserAt(toPoint(e));
    if (live) setLive((points) => (points ? [...points, toPoint(e)] : points));
    else if (erasing.current) eraseAt(toPoint(e));
  }
  function onPadUp() {
    erasing.current = false;
    if (live) {
      const points = thinPoints(live);
      setLive(null);
      if (points.length > 0 && strokeTool) onStroke(number, points, strokeTool);
    }
  }

  const markers = drawings.filter((d) => d.tool === "marker");
  const pens = drawings.filter((d) => d.tool === "pen");
  const viewBox = `0 0 ${page.width} ${page.height}`;
  const liveStroke =
    live && strokeTool ? <Stroke d={pathFromPoints(live)} tool={strokeTool} color={color} tone={tone} width={STROKE_WIDTH[strokeTool]} /> : null;

  // Far pages show no marks (they are worked out again when the page comes near).
  const shown = near ? painted : EMPTY;
  return (
    <div className="rd-sheet" style={{ width, height }}>
      <div
        className="rd-page"
        data-page={number}
        ref={pageRef}
        style={{ width, height }}
        onPointerDown={(e) => {
          if (tool !== "highlight" || e.button !== 0 || (e.target as Element).closest("[data-start]")) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          e.preventDefault();
          window.getSelection()?.removeAllRanges();
          setLive([toPoint(e)]);
        }}
        onPointerMove={(e) => {
          if (tool === "highlight" && live) setLive((points) => (points ? [...points, toPoint(e)] : points));
        }}
        onPointerUp={() => {
          if (tool !== "highlight" || !live) return;
          const points = thinPoints(live);
          setLive(null);
          // A click without a drag draws nothing.
          const span = points.length > 1 ? Math.hypot(points[points.length - 1]![0] - points[0]![0], points[points.length - 1]![1] - points[0]![1]) : 0;
          if (span * scale > 6) onStroke(number, points, "marker");
        }}
      >
        <div className="rd-under" aria-hidden="true">
          {shown.fills.map((p) => (
            <div key={p.key} className={p.fresh ? "rd-highlight rd-fresh" : "rd-highlight"} style={{ left: p.left, top: p.top, width: p.width, height: p.height, background: fillColor(p.color, p.tone) }} />
          ))}
          <svg className="rd-ink" viewBox={viewBox} preserveAspectRatio="none">
            {markers.map((d) => (
              <Stroke key={d.id} d={pathFromPoints(d.points)} tool="marker" color={d.color} tone={d.tone} width={d.width} />
            ))}
            {strokeTool === "marker" && liveStroke}
          </svg>
          {shown.marks.map((p) => (
            <div key={p.key} className="rd-mark" style={{ left: p.left, top: p.top, width: p.width, height: p.height }} />
          ))}
          {shown.matches.map((p) => (
            <div
              key={p.key}
              className={p.current ? "rd-match rd-match--current" : "rd-match"}
              data-current-match={p.current ? "true" : undefined}
              style={{ left: p.left, top: p.top, width: p.width, height: p.height }}
            />
          ))}
        </div>
        {near && strips.map((strip) => <Strip key={`${strip.top}-${strip.height}`} page={page} zoom={zoom} top={strip.top} height={strip.height} />)}
        <div className="rd-over" aria-hidden="true">
          {shown.lines.map((p) => (
            <div
              key={p.key}
              className={`rd-line rd-line--${p.style}${p.fresh ? " rd-fresh" : ""}`}
              style={{ left: p.left, top: p.top, width: p.width, height: p.height, background: INK_COLORS[p.color] }}
            />
          ))}
          {shown.connections.map((mark) => (
            <div key={mark.key} className={`rd-passage-mark rd-edge-${mark.color}${mark.dashed ? " rd-passage-mark--dashed" : ""}`}
              style={{ left: mark.left, top: mark.top, width: mark.width, height: mark.height }}>
              {mark.marker && <span>{mark.marker}</span>}
            </div>
          ))}
          {shown.rings.map((p) => (
            <div key={p.key} className="rd-ring" style={{ left: p.left, top: p.top, width: p.width, height: p.height }} />
          ))}
          <svg className="rd-ink" viewBox={viewBox} preserveAspectRatio="none">
            {pens.map((d) => (
              <Stroke key={d.id} d={pathFromPoints(d.points)} tool="pen" color={d.color} width={d.width} />
            ))}
            {tool === "pen" && liveStroke}
          </svg>
        </div>
        <div className={TEXT_LAYER_CLASS} ref={layerRef}>
          {near && text.spans.map((span, i) => {
            const style = spanStyles[i];
            if (!style) return null;
            return (
              <span key={span.start} data-start={span.start} data-end={span.end} style={style}>
                {text.text.slice(span.start, span.end)}
              </span>
            );
          })}
        </div>
        {padActive && (
          <div
            className={`rd-drawpad rd-drawpad--${tool}`}
            aria-label={`${tool === "eraser" ? "Erase strokes on" : `Draw on`} page ${number}`}
            onPointerDown={onPadDown}
            onPointerMove={onPadMove}
            onPointerUp={onPadUp}
            onPointerCancel={onPadUp}
            onPointerLeave={() => setEraserAt(null)}
          >
            {tool === "eraser" && eraserAt && (
              <span
                className="rd-eraser-ring"
                style={{ left: eraserAt[0] * scale, top: eraserAt[1] * scale, width: eraserRadius * 2 * scale, height: eraserRadius * 2 * scale }}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** One strip of a page's drawing. It draws itself when it comes near the window and lets go of its memory when far. */
function Strip({ page, zoom, top, height }: { page: PdfPage; zoom: number; top: number; height: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry?.isIntersecting ?? false), { root: el.closest(".rd-pages"), rootMargin: "700px 0px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (!visible) {
      canvas.width = 0;
      canvas.height = 0;
      return;
    }
    const handle = page.renderStrip(canvas, zoom, top, height);
    handle.done.catch(() => undefined);
    return () => handle.cancel();
  }, [page, zoom, top, height, visible]);
  return <canvas ref={ref} className="rd-canvas rd-strip" style={{ top, height }} aria-hidden="true" />;
}
