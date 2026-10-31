import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  makeAnchor,
  openPdf,
  resolveAnchor,
  trimRange,
  type PageText,
  type PdfDocument,
  type PdfPage,
  type ScreenBox,
} from "@wrider/pdf";
import type { Database, HighlightColor, HighlightRecord, WriderSchema } from "@wrider/storage";
import { rectsForRange, selectionToPieces, TEXT_LAYER_CLASS } from "./selection";
import "./reader.css";



/** The four highlight colors (docs/DESIGN.md). They carry no meaning. */
export const HIGHLIGHT_COLORS: Record<HighlightColor, string> = {
  yellow: "#FCE9A6",
  blue: "#CFE3F7",
  pink: "#F7D4DE",
  green: "#D2EDDF",
};

const SCALE_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];

interface LoadedPage {
  page: PdfPage;
  text: PageText & { items: import("@wrider/pdf").PdfTextItem[] };
}

interface PendingSelection {
  pieces: { page: number; start: number; end: number; quote: string }[];
  left: number;
  top: number;
}

let measureContext: CanvasRenderingContext2D | null = null;

/** How much to stretch a text span so its glyphs cover the same width as the PDF's text. */
function scaleXFor(text: string, fontSize: number, targetWidth: number): number {
  if (typeof document === "undefined" || text.length === 0) return 1;
  measureContext ??= document.createElement("canvas").getContext("2d");
  if (!measureContext) return 1;
  measureContext.font = `${fontSize}px sans-serif`;
  const measured = measureContext.measureText(text).width;
  return measured > 0 && targetWidth > 0 ? targetWidth / measured : 1;
}

interface PaintedRect {
  key: string;
  color: HighlightColor;
  left: number;
  top: number;
  width: number;
  height: number;
}

interface PageViewProps {
  loaded: LoadedPage;
  number: number;
  scale: number;
  highlights: HighlightRecord[];
}

function PageView({ loaded, number, scale, highlights }: PageViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const [painted, setPainted] = useState<PaintedRect[]>([]);

  const { page, text } = loaded;
  const boxes: ScreenBox[] = useMemo(() => page.layout(text.items, scale), [page, text, scale]);
  const width = page.width * scale;
  const height = page.height * scale;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const handle = page.render(canvas, scale);
    // Drawing again on the same canvas is only allowed after the old drawing is cancelled.
    handle.done.catch(() => undefined);
    return () => handle.cancel();
  }, [page, scale]);

  // Paint highlights from their stored offsets. Done after layout so the spans exist.
  useLayoutEffect(() => {
    const pageEl = pageRef.current;
    const layer = pageEl?.querySelector<HTMLElement>(`.${TEXT_LAYER_CLASS}`);
    if (!pageEl || !layer) return;
    const origin = pageEl.getBoundingClientRect();
    const next: PaintedRect[] = [];
    for (const h of highlights) {
      const where = resolveAnchor(text.text, h);
      if (!where) continue;
      for (const r of rectsForRange(layer, where.start, where.end)) {
        next.push({
          key: `${h.id}-${next.length}`,
          color: h.color,
          left: r.left - origin.left,
          top: r.top - origin.top,
          width: r.width,
          height: r.height,
        });
      }
    }
    setPainted(next);
  }, [highlights, text, boxes, scale]);

  return (
    <div className="rd-page" data-page={number} ref={pageRef} style={{ width, height }}>
      <canvas ref={canvasRef} className="rd-canvas" aria-hidden="true" />
      <div className="rd-highlights" aria-hidden="true">
        {painted.map((p) => (
          <div
            key={p.key}
            className="rd-highlight"
            style={{ left: p.left, top: p.top, width: p.width, height: p.height, background: HIGHLIGHT_COLORS[p.color] }}
          />
        ))}
      </div>
      <div className={TEXT_LAYER_CLASS}>
        {text.spans.map((span) => {
          const box = boxes[span.item];
          if (!box) return null;
          const style: CSSProperties = {
            left: box.left,
            top: box.top,
            fontSize: box.fontSize,
            transform: `scaleX(${scaleXFor(text.text.slice(span.start, span.end), box.fontSize, box.width)})`,
          };
          return (
            <span key={span.start} data-start={span.start} data-end={span.end} style={style}>
              {text.text.slice(span.start, span.end)}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** Highlights for the sidebar, with the quoted text read from the page. */
function visibleHighlights(
  highlights: HighlightRecord[],
  scope: "page" | "all",
  colorFilter: HighlightColor | "all",
  pages: LoadedPage[],
  currentPage?: number,
): { h: HighlightRecord; quote: string }[] {
  return highlights
    .filter((h) => colorFilter === "all" || h.color === colorFilter)
    .filter((h) => scope === "all" || h.page === (currentPage ?? h.page))
    .sort((a, b) => a.page - b.page || a.start - b.start)
    .map((h) => ({ h, quote: pages[h.page - 1]?.text.text.slice(h.start, h.end) ?? h.quote }));
}

export interface ReaderViewProps {
  db: Database<WriderSchema>;
}

export function ReaderView({ db }: ReaderViewProps) {
  const [doc, setDoc] = useState<PdfDocument | null>(null);
  const [fileId, setFileId] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [pages, setPages] = useState<LoadedPage[]>([]);
  const [highlights, setHighlights] = useState<HighlightRecord[]>([]);
  const [scale, setScale] = useState(1.25);
  const [pending, setPending] = useState<PendingSelection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [scope, setScope] = useState<"page" | "all">("all");
  const [colorFilter, setColorFilter] = useState<HighlightColor | "all">("all");
  const [jumpValue, setJumpValue] = useState("1");
  const [currentPage, setCurrentPage] = useState(1);

  // The page under the middle of the window is the "current" page.
  function trackCurrentPage() {
    const root = rootRef.current;
    if (!root) return;
    const middle = window.innerHeight / 2;
    let best = 1;
    let bestDistance = Infinity;
    root.querySelectorAll<HTMLElement>("[data-page]").forEach((el) => {
      const r = el.getBoundingClientRect();
      const distance = r.top <= middle && r.bottom >= middle ? 0 : Math.min(Math.abs(r.top - middle), Math.abs(r.bottom - middle));
      if (distance < bestDistance) {
        bestDistance = distance;
        best = Number(el.dataset.page);
      }
    });
    setCurrentPage(best);
    setJumpValue(String(best));
  }

  function showPage(page: number) {
    rootRef.current?.querySelector<HTMLElement>(`[data-page="${page}"]`)?.scrollIntoView({ block: "center" });
    setJumpValue(String(page));
  }

  function jumpToTyped(e: React.FormEvent) {
    e.preventDefault();
    const n = Math.round(Number(jumpValue));
    if (n >= 1 && n <= pages.length) showPage(n);
    else setJumpValue(String(pages.length ? 1 : 0));
  }

  async function removeHighlight(id: string) {
    await db.collection("highlights").delete(id);
    setHighlights((prev) => prev.filter((h) => h.id !== id));
  }

  // Open the most recently imported PDF on start.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const files = await db.collection("readerFiles").list();
      const latest = files.sort((a, b) => b.addedAt - a.addedAt)[0];
      if (latest && !cancelled) await openStoredFile(latest.id, latest.name);
    })().catch((e: unknown) => setError(String(e)));
    return () => {
      cancelled = true;
    };
    // Opened once on start; openStoredFile is stable enough for this single load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db]);

  async function openStoredFile(id: string, name: string) {
    const record = await db.collection("readerFiles").get(id);
    if (!record) return;
    const opened = await openPdf(record.data);
    const loaded: LoadedPage[] = [];
    for (let n = 1; n <= opened.numPages; n++) {
      const page = await opened.getPage(n);
      loaded.push({ page, text: await page.getText() });
    }
    const saved = await db.collection("highlights").where("fileId", id);
    setDoc(opened);
    setFileId(id);
    setFileName(name);
    setPages(loaded);
    setHighlights(saved);
    setPending(null);
  }

  async function importFile(file: File) {
    setError(null);
    const id = crypto.randomUUID();
    await db.collection("readerFiles").put({
      id,
      name: file.name,
      data: await file.arrayBuffer(),
      pageCount: 0,
      lastPage: 1,
      addedAt: Date.now(),
    });
    await openStoredFile(id, file.name);
  }

  // Read the selection after a mouse release or key press inside the document.
  function readSelection() {
    const root = rootRef.current;
    const selection = window.getSelection();
    if (!root || !selection) return setPending(null);
    const raw = selectionToPieces(root, selection);
    const pieces = raw.flatMap((piece) => {
      const loaded = pages[piece.page - 1];
      if (!loaded) return [];
      const trimmed = trimRange(loaded.text.text, piece.start, piece.end);
      if (trimmed.end <= trimmed.start) return [];
      return [{ ...trimmed, page: piece.page, quote: loaded.text.text.slice(trimmed.start, trimmed.end) }];
    });
    if (pieces.length === 0 || selection.rangeCount === 0) return setPending(null);
    const rect = selection.getRangeAt(0).getBoundingClientRect();
    setPending({ pieces, left: rect.left + rect.width / 2, top: rect.top });
  }

  async function highlight(color: HighlightColor) {
    if (!pending || !fileId) return;
    const created: HighlightRecord[] = [];
    for (const piece of pending.pieces) {
      const text = pages[piece.page - 1]?.text.text ?? "";
      const anchor = makeAnchor(text, piece.start, piece.end);
      const record: HighlightRecord = {
        id: crypto.randomUUID(),
        fileId,
        page: piece.page,
        color,
        createdAt: Date.now(),
        ...anchor,
      };
      await db.collection("highlights").put(record);
      created.push(record);
    }
    setHighlights((prev) => [...prev, ...created]);
    window.getSelection()?.removeAllRanges();
    setPending(null);
  }

  function copySelection() {
    if (!pending) return;
    void navigator.clipboard?.writeText(pending.pieces.map((p) => p.quote).join("\n"));
    window.getSelection()?.removeAllRanges();
    setPending(null);
  }

  const zoomIndex = Math.max(0, SCALE_STEPS.findIndex((s) => s >= scale));
  const lostCount = useMemo(
    () =>
      highlights.filter((h) => {
        const loaded = pages[h.page - 1];
        return loaded && !resolveAnchor(loaded.text.text, h);
      }).length,
    [highlights, pages],
  );

  return (
    <div className="rd-root">
      <header className="rd-header">
        <label className="rd-import">
          <span>Import PDF</span>
          <input
            type="file"
            accept="application/pdf"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void importFile(file);
              e.target.value = "";
            }}
          />
        </label>
        <span className="rd-filename" title={fileName}>{fileName || "No file open"}</span>
        {pages.length > 0 && (
          <form className="rd-jump" onSubmit={jumpToTyped}>
            <label>
              Page
              <input inputMode="numeric" value={jumpValue} onChange={(e) => setJumpValue(e.target.value)} aria-describedby="rd-of" />
            </label>
            <span id="rd-of">of {pages.length}</span>
          </form>
        )}
        <div className="rd-zoom" role="group" aria-label="Zoom">
          <button type="button" aria-label="Zoom out" disabled={zoomIndex <= 0} onClick={() => setScale(SCALE_STEPS[Math.max(0, zoomIndex - 1)] ?? scale)}>−</button>
          <span aria-live="polite">{Math.round(scale * 100)}%</span>
          <button type="button" aria-label="Zoom in" disabled={zoomIndex >= SCALE_STEPS.length - 1} onClick={() => setScale(SCALE_STEPS[Math.min(SCALE_STEPS.length - 1, zoomIndex + 1)] ?? scale)}>+</button>
        </div>
        {lostCount > 0 && <span className="rd-warn">{lostCount} highlight(s) not found in this text</span>}
      </header>
      {error && <p role="alert" className="rd-error">{error}</p>}

      <div className="rd-body">
      <div className="rd-pages" ref={rootRef} onMouseUp={readSelection} onKeyUp={readSelection} onScroll={trackCurrentPage}>
        {doc === null && <p className="rd-empty">Import a PDF to start reading.</p>}
        {pages.map((loaded, i) => (
          <PageView
            key={`${fileId}-${i + 1}`}
            loaded={loaded}
            number={i + 1}
            scale={scale}
            highlights={highlights.filter((h) => h.page === i + 1)}
          />
        ))}
      </div>

        {sidebarOpen ? (
          <aside className="rd-sidebar" aria-label="Reader sidebar">
            <div className="rd-sidebar-head">
              <h2>Highlights</h2>
              <button type="button" aria-expanded="true" aria-label="Hide sidebar" onClick={() => setSidebarOpen(false)}>›</button>
            </div>
            <div className="rd-filters">
              <div className="rd-segment" role="group" aria-label="Show highlights">
                <button type="button" aria-pressed={scope === "page"} onClick={() => setScope("page")}>This page</button>
                <button type="button" aria-pressed={scope === "all"} onClick={() => setScope("all")}>All pages</button>
              </div>
              <div className="rd-colors" role="group" aria-label="Filter by color">
                <button type="button" aria-pressed={colorFilter === "all"} onClick={() => setColorFilter("all")}>All</button>
                {(Object.keys(HIGHLIGHT_COLORS) as HighlightColor[]).map((color) => (
                  <button
                    key={color}
                    type="button"
                    aria-label={`Show ${color} highlights`}
                    aria-pressed={colorFilter === color}
                    className="rd-dot"
                    style={{ background: HIGHLIGHT_COLORS[color] }}
                    onClick={() => setColorFilter(color)}
                  />
                ))}
              </div>
            </div>
            <ul className="rd-list">
              {visibleHighlights(highlights, scope, colorFilter, pages, currentPage).map(({ h, quote }) => (
                <li key={h.id} className="rd-item">
                  <span className="rd-item-dot" style={{ background: HIGHLIGHT_COLORS[h.color] }} aria-hidden="true" />
                  <div className="rd-item-body">
                    <p className="rd-item-quote">“{quote}”</p>
                    <p className="rd-item-meta">p. {h.page}</p>
                    <div className="rd-item-actions">
                      <button type="button" onClick={() => showPage(h.page)}>Show on page</button>
                      <button type="button" onClick={() => void navigator.clipboard?.writeText(quote)}>Copy</button>
                      <button type="button" onClick={() => void removeHighlight(h.id)}>Remove</button>
                    </div>
                  </div>
                </li>
              ))}
              {visibleHighlights(highlights, scope, colorFilter, pages, currentPage).length === 0 && (
                <li className="rd-empty-list">No highlights here yet. Select text in the PDF to add one.</li>
              )}
            </ul>
          </aside>
        ) : (
          <button type="button" className="rd-sidebar-open" aria-label="Show sidebar" onClick={() => setSidebarOpen(true)}>‹</button>
        )}
      </div>

      {pending && (
        <div
          className="rd-selbar"
          role="toolbar"
          aria-label="Selected text"
          style={{ left: pending.left, top: pending.top }}
          // Keep the text selection while the bar's buttons are pressed.
          onMouseDown={(e) => e.preventDefault()}
        >
          {(Object.keys(HIGHLIGHT_COLORS) as HighlightColor[]).map((color) => (
            <button
              key={color}
              type="button"
              className="rd-dot"
              aria-label={`Highlight ${color}`}
              style={{ background: HIGHLIGHT_COLORS[color] }}
              onClick={() => void highlight(color)}
            />
          ))}
          <button type="button" disabled title="Coming in the next step">Note</button>
          <button type="button" disabled title="Coming in the next step">Define</button>
          <button type="button" onClick={copySelection}>Copy</button>
        </div>
      )}
    </div>
  );
}
