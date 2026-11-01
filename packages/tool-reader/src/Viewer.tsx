import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type DragEvent, type ReactNode } from "react";
import { makeAnchor, pageBox, resolveAnchor, trimRange } from "@prime/pdf";
import type { ColorTone, Database, DrawingRecord, HighlightColor, HighlightRecord, MarkupStyle, NoteRecord, PrimeSchema } from "@prime/storage";
import { dictionary } from "./dictionary";
import type { Point } from "./ink";
import { docTitle as baseName, insertQuote, notesDocx, notesPdf } from "./notesDoc";
import { NotesPanel, type NotesLayout } from "./NotesPanel";
import { PageView } from "./PageView";
import { oneOf, usePref } from "./prefs";
import { findMatches, stepMatch, type Match } from "./search";
import { pageAtMiddle, scrollToCurrentMatch, scrollToPage } from "./scroll";
import { offsetFromPoint, selectionToPieces } from "./selection";
import { MarkBar, SelectionBar } from "./SelectionBar";
import { installSelectionHelper } from "./selectionHelper";
import { Thumbnails } from "./Thumbnails";
import { InfoPanel, Toolbar, TOOL_KEYS, type ExportFormat } from "./Toolbar";
import { IssueCard } from "./IssueCard";
import type { Theme } from "./MoreMenu";
import { ERASER_RADIUS, isColor, isDrawingTool, isEraserSize, isMarkupTool, isTone, isTool, STROKE_WIDTH, type EraserSize, type Tool } from "./tools";
import type { PendingSelection, SelectionPiece } from "./types";
import { useAnnotations } from "./useAnnotations";
import { useNotebook } from "./useNotebook";
import type { ActiveFile } from "./useDocument";
import { fitScale, MAX_SCALE, MIN_SCALE, stepScale } from "./zoom";

const NO_HIGHLIGHTS: HighlightRecord[] = [];
const NO_NOTES: NoteRecord[] = [];
const NO_DRAWINGS: DrawingRecord[] = [];
const NO_MATCHES: Match[] = [];
/** Left plus right padding around the pages (see .rd-pages-inner). */
const PAGES_PADDING = 56;
/** The gap between the two pages in the two-page view (see .rd-pages-inner--two). */
const SPREAD_GAP = 10;
const MemoPage = memo(PageView);
const define = (text: string) => dictionary.define(text);
const isView = oneOf<"single" | "two">("single", "two");
const isLayout = oneOf<NotesLayout>("docked", "floating");
const isBool = (v: unknown): v is boolean => typeof v === "boolean";
const isTheme = oneOf<Theme>("light", "dark", "system");

// Whether the system is in dark mode, kept up to date when it changes.
const DARK_QUERY = "(prefers-color-scheme: dark)";
const subscribeDark = (change: () => void) => {
  const query = window.matchMedia?.(DARK_QUERY);
  query?.addEventListener("change", change);
  return () => query?.removeEventListener("change", change);
};
const systemIsDark = () => window.matchMedia?.(DARK_QUERY).matches === true;

function groupByPage<T extends { page: number }>(items: readonly T[]): Map<number, T[]> {
  const groups = new Map<number, T[]>();
  for (const item of items) groups.set(item.page, [...(groups.get(item.page) ?? []), item]);
  return groups;
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

interface ActiveMark {
  id: string;
  left: number;
  top: number;
  bottom: number;
}

/** A pinch in progress: the page is scaled with CSS for speed, then drawn again sharply when it ends. */
interface Pinch {
  factor: number;
  originX: number;
  originY: number;
  viewX: number;
  viewY: number;
}

export interface ViewerProps {
  db: Database<PrimeSchema>;
  active: ActiveFile | null;
  loading: boolean;
  error: string | null;
  /** The Documents menu: the list of saved documents. */
  library: ReactNode;
  /** Shown while a link or file is being opened, e.g. "Opening link…". */
  busy: string | null;
  onImport(file: File): void;
  onOpenLink(url: string): void;
  onRemove(id: string): void;
  onRememberPage(page: number): void;
  /** Starts the guided tour. */
  onTour(): void;
  /** Opens the sample paper. */
  onSample(): void;
  /** Closes the "couldn't open" card. */
  onDismissError(): void;
}

/** Everything about the open PDF. Remount it (give it a new key) for another file. */
export function Viewer({ db, active, loading, error, library, busy, onImport, onOpenLink, onRemove, onRememberPage, onTour, onSample, onDismissError }: ViewerProps) {
  const pages = useMemo(() => active?.pages ?? [], [active]);
  const annotations = useAnnotations(db, active?.id ?? null);
  const { highlights, summaries, drawings } = annotations;
  const notebook = useNotebook(db, active?.id ?? null);

  const [tool, setTool] = usePref<Tool>("tool", "select", isTool);
  const [color, setColorPref] = usePref<HighlightColor>("color", "yellow", isColor);
  const [tone, setTone] = usePref<ColorTone>("tone", "light", isTone);
  const [eraserSize, setEraserSize] = usePref<EraserSize>("eraser-size", "medium", isEraserSize);
  const [view, setView] = usePref<"single" | "two">("view", "single", isView);
  const [notesLayout, setNotesLayout] = usePref<NotesLayout>("notes-layout", "docked", isLayout);
  const [notesOpen, setNotesOpen] = usePref<boolean>("notes-open", true, isBool);
  const [thumbsOpen, setThumbsOpen] = usePref<boolean>("pages-open", true, isBool);
  const [theme, setTheme] = usePref<Theme>("theme", "light", isTheme);
  const systemDark = useSyncExternalStore(subscribeDark, systemIsDark, () => false);
  const dark = theme === "dark" || (theme === "system" && systemDark);

  const [zoom, setZoom] = useState<"fit" | number>("fit");
  const [availableWidth, setAvailableWidth] = useState(0);
  const [pinch, setPinch] = useState<Pinch | null>(null);
  const [pending, setPending] = useState<PendingSelection | null>(null);
  const [focusRequest, setFocusRequest] = useState<{ caret: number; at: number } | null>(null);
  const [activeMark, setActiveMark] = useState<ActiveMark | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [jumpValue, setJumpValue] = useState("1");
  const [query, setQuery] = useState("");
  const [matchIndex, setMatchIndex] = useState(0);
  const [dragging, setDragging] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const findRef = useRef<HTMLInputElement>(null);
  const restoredRef = useRef(false);
  const frameRef = useRef(0);
  const pinchRef = useRef<Pinch | null>(null);
  const pinchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const scrollAfterZoom = useRef<{ x: number; y: number; viewX: number; viewY: number } | null>(null);
  // Where the caret was in the notes, so a quoted passage goes where the reader was writing.
  const caretRef = useRef<number | null>(null);

  const widestPage = useMemo(() => pages.reduce((widest, p) => Math.max(widest, p.page.width), 0), [pages]);
  // Two pages sit side by side as separate sheets, with a gap between them.
  const scale = zoom === "fit" ? fitScale(availableWidth - PAGES_PADDING, view === "two" ? widestPage * 2 : widestPage, view === "two" ? SPREAD_GAP : 0) : zoom;
  const padActive = isDrawingTool(tool) || tool === "eraser";

  // ---------- go back to where the reader stopped (once; the page may still be a stand-in) ----------
  const activeId = active?.id ?? null;
  const lastPageRef = useRef(active?.lastPage ?? 1);
  useEffect(() => {
    if (!activeId) return;
    const lastPage = lastPageRef.current;
    const frame = requestAnimationFrame(() => {
      scrollToPage(rootRef.current, lastPage);
      restoredRef.current = true;
    });
    return () => cancelAnimationFrame(frame);
  }, [activeId]);

  useEffect(() => {
    const root = rootRef.current;
    return root ? installSelectionHelper(root) : undefined;
  }, []);

  // Light, dark or the system's choice, for the whole page (pure black and white).
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "system") delete root.dataset.theme;
    else root.dataset.theme = theme;
  }, [theme]);

  // The document's name goes in the browser tab (the toolbar keeps only an icon for it).
  useEffect(() => {
    const previous = document.title;
    if (active) document.title = `${active.name.replace(/\.pdf$/i, "")} — PRIME Reader`;
    return () => {
      document.title = previous;
    };
  }, [active]);

  function setColor(next: HighlightColor, nextTone: ColorTone) {
    setColorPref(next);
    setTone(nextTone);
  }

  function onScroll() {
    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(() => {
      const page = pageAtMiddle(rootRef.current, window.innerHeight / 2);
      setCurrentPage(page);
      setJumpValue(String(page));
      if (restoredRef.current) onRememberPage(page);
    });
  }

  function showPage(page: number) {
    scrollToPage(rootRef.current, page);
    setJumpValue(String(page));
  }

  function jumpToTyped() {
    const n = Math.round(Number(jumpValue));
    if (n >= 1 && n <= pageCount) showPage(n);
    else setJumpValue(String(currentPage));
  }

  function chooseTool(next: Tool) {
    setTool(next);
    setActiveMark(null);
    if (next !== "select") setPending(null);
  }

  // ---------- keys: tools, zoom, search ----------
  function zoomTo(next: number) {
    setZoom(Math.min(MAX_SCALE, Math.max(MIN_SCALE, next)));
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (pages.length === 0) return;
      const key = e.key.toLowerCase();
      if (e.metaKey || e.ctrlKey) {
        if (key === "f") {
          e.preventDefault();
          findRef.current?.focus();
          findRef.current?.select();
        } else if (key === "=" || key === "+") {
          e.preventDefault();
          zoomTo(stepScale(scale, 1));
        } else if (key === "-") {
          e.preventDefault();
          zoomTo(stepScale(scale, -1));
        } else if (key === "0") {
          e.preventDefault();
          setZoom("fit");
        }
        return;
      }
      // An Esc already used by a menu, popover or card does not also switch tools.
      if (e.altKey || e.defaultPrevented || isTyping(e.target)) return;
      if (key === "escape") chooseTool("select");
      else if (TOOL_KEYS[key]) chooseTool(TOOL_KEYS[key]);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Trackpad pinch (a wheel event with ctrlKey) zooms around the pointer.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    function onWheel(e: WheelEvent) {
      if (!e.ctrlKey || !innerRef.current || !root) return;
      e.preventDefault();
      const inner = innerRef.current.getBoundingClientRect();
      const viewBox = root.getBoundingClientRect();
      const current = pinchRef.current ?? {
        factor: 1,
        originX: e.clientX - inner.left,
        originY: e.clientY - inner.top,
        viewX: e.clientX - viewBox.left,
        viewY: e.clientY - viewBox.top,
      };
      const factor = Math.min(MAX_SCALE / scale, Math.max(MIN_SCALE / scale, current.factor * Math.exp(-e.deltaY * 0.01)));
      const next = { ...current, factor };
      pinchRef.current = next;
      setPinch(next);
      clearTimeout(pinchTimer.current);
      pinchTimer.current = setTimeout(() => {
        const done = pinchRef.current;
        pinchRef.current = null;
        setPinch(null);
        if (!done || Math.abs(done.factor - 1) < 0.01) return;
        const target = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round(scale * done.factor * 100) / 100));
        const ratio = target / scale;
        const innerLeft = innerRef.current ? innerRef.current.offsetLeft : 0;
        const innerTop = innerRef.current ? innerRef.current.offsetTop : 0;
        scrollAfterZoom.current = { x: innerLeft + done.originX * ratio, y: innerTop + done.originY * ratio, viewX: done.viewX, viewY: done.viewY };
        setZoom(target);
      }, 180);
    }
    root.addEventListener("wheel", onWheel, { passive: false });
    return () => root.removeEventListener("wheel", onWheel);
  }, [scale]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const pendingScroll = scrollAfterZoom.current;
    if (!root || !pendingScroll) return;
    scrollAfterZoom.current = null;
    root.scrollLeft = pendingScroll.x - pendingScroll.viewX;
    root.scrollTop = pendingScroll.y - pendingScroll.viewY;
  }, [scale]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setAvailableWidth(entry ? entry.contentRect.width : 0));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // ---------- find in document ----------
  const matches = useMemo(() => findMatches(pages.map((p) => p.text.text), query), [pages, query]);
  const current = matches[matchIndex] ?? null;
  const matchesByPage = useMemo(() => groupByPage(matches), [matches]);

  useEffect(() => {
    if (current) scrollToCurrentMatch(rootRef.current, current.page);
  }, [current]);

  // ---------- selection, marks ----------
  function selectedPieces(): { pieces: SelectionPiece[]; rect: DOMRect } | null {
    const root = rootRef.current;
    const selection = window.getSelection();
    if (!root || !selection || selection.rangeCount === 0) return null;
    const pieces = selectionToPieces(root, selection).flatMap((piece) => {
      const loaded = pages[piece.page - 1];
      if (!loaded) return [];
      const trimmed = trimRange(loaded.text.text, piece.start, piece.end);
      if (trimmed.end <= trimmed.start) return [];
      return [{ ...trimmed, page: piece.page, quote: loaded.text.text.slice(trimmed.start, trimmed.end) }];
    });
    return pieces.length > 0 ? { pieces, rect: selection.getRangeAt(0).getBoundingClientRect() } : null;
  }

  function readSelection() {
    const found = selectedPieces();
    if (!found) return setPending(null);
    setPending({ pieces: found.pieces, left: found.rect.left + found.rect.width / 2, top: found.rect.top, bottom: found.rect.bottom });
  }

  async function mark(pieces: SelectionPiece[], markColor: HighlightColor, style: MarkupStyle) {
    if (!active) return;
    const created: HighlightRecord[] = pieces.map((piece) => ({
      id: crypto.randomUUID(),
      fileId: active.id,
      page: piece.page,
      color: markColor,
      style,
      tone,
      createdAt: Date.now(),
      ...makeAnchor(pages[piece.page - 1]?.text.text ?? "", piece.start, piece.end),
    }));
    window.getSelection()?.removeAllRanges();
    setPending(null);
    await annotations.addHighlights(created);
  }

  function onPointerUp(e: React.MouseEvent) {
    if (padActive) return;
    const selection = window.getSelection();
    if (selection && !selection.isCollapsed) {
      setActiveMark(null);
      if (isMarkupTool(tool)) {
        // Highlight, underline or strike mode: mark what was dragged over straight away.
        const found = selectedPieces();
        if (found) void mark(found.pieces, color, tool);
        return;
      }
      return readSelection();
    }
    closeBar();
    const root = rootRef.current;
    const hit = root ? offsetFromPoint(root, e.clientX, e.clientY) : null;
    const pageText = hit ? pages[hit.page - 1]?.text.text : undefined;
    const clicked =
      hit && pageText !== undefined
        ? highlights.find((h) => {
            if (h.page !== hit.page) return false;
            const where = resolveAnchor(pageText, h);
            return where !== null && hit.offset >= where.start && hit.offset < where.end;
          })
        : undefined;
    setActiveMark(clicked ? { id: clicked.id, left: e.clientX, top: e.clientY - 14, bottom: e.clientY + 14 } : null);
  }

  function closeBar() {
    setPending(null);
  }

  function dismissSelection() {
    window.getSelection()?.removeAllRanges();
    closeBar();
  }

  /** Note: quotes the passages into the notes document where the reader was writing, then focuses it there. */
  function quoteToNotes(pieces: SelectionPiece[]) {
    let text = notebook.text;
    let caret = caretRef.current ?? text.length;
    for (const piece of pieces) ({ text, caret } = insertQuote(text, caret, piece.quote, piece.page));
    notebook.setText(text);
    caretRef.current = caret;
    if (!notesOpen) setNotesOpen(true);
    setFocusRequest({ caret, at: Date.now() });
    dismissSelection();
  }

  function noteOnMark() {
    const h = highlights.find((x) => x.id === activeMark?.id);
    const pageText = h ? pages[h.page - 1]?.text.text : undefined;
    const where = h && pageText !== undefined ? resolveAnchor(pageText, h) : null;
    setActiveMark(null);
    if (!h || !where || pageText === undefined) return;
    quoteToNotes([{ page: h.page, start: where.start, end: where.end, quote: pageText.slice(where.start, where.end) }]);
  }

  function copySelection() {
    if (!pending) return;
    void navigator.clipboard?.writeText(pending.pieces.map((p) => p.quote).join("\n"));
    dismissSelection();
  }

  function addStroke(page: number, points: Point[]) {
    if (!active || !isDrawingTool(tool)) return;
    void annotations.addDrawing({
      id: crypto.randomUUID(), fileId: active.id, page, tool, color, tone, width: STROKE_WIDTH[tool], points, createdAt: Date.now(),
    });
  }

  function eraseStroke(id: string, pieces: Point[][]) {
    const original = drawings.find((d) => d.id === id);
    if (!original) return;
    void annotations.replaceDrawing(
      id,
      pieces.map((points) => ({ ...original, id: crypto.randomUUID(), points, createdAt: Date.now() })),
    );
  }

  /** Clean all: removes every mark and stroke on one page, or on all pages. Notes are kept. */
  function clearMarks(page: number | "all") {
    const on = <T extends { page: number }>(x: T) => page === "all" || x.page === page;
    void annotations.removeMany({ highlights: highlights.filter(on).map((h) => h.id), drawings: drawings.filter(on).map((d) => d.id) });
    setActiveMark(null);
  }

  function saveFile(data: BlobPart, name: string, type: string) {
    const url = URL.createObjectURL(new Blob([data], { type }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /** Download: the PDF with annotations drawn in, the PDF as imported, or the notes as PDF or Word (Google Docs opens Word files). */
  async function exportAs(format: ExportFormat) {
    if (!active) return;
    setExportError(null);
    const base = baseName(active.name);
    // Downloads follow the look on screen: dark mode gives dark pages with white ink.
    const input = { fileName: active.name, notebook: notebook.text, highlights, summaries, dark };
    setExporting(true);
    try {
      if (format === "notes-pdf") return saveFile(await notesPdf(input), `${base} - notes.pdf`, "application/pdf");
      if (format === "notes-word" || format === "notes-gdocs") {
        return saveFile(await notesDocx(input), `${base} - notes.docx`, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
      }
      if (format === "annotated" && !active.complete) return setExportError("Still reading the document's pages. Try again in a moment.");
      const record = await db.collection("readerFiles").get(active.id);
      if (!record) return setExportError("The document is no longer saved on this device.");
      if (format === "original") return saveFile(record.data, `${base}.pdf`, "application/pdf");
      const { annotatedPdf } = await import("./exportPdf"); // loaded only when downloading
      const bytes = await annotatedPdf({ data: record.data, name: active.name, pages, highlights, drawings, notebook: notebook.text, summaries, dark });
      saveFile(new Uint8Array(bytes), `${base} (annotated).pdf`, "application/pdf");
    } catch (e) {
      setExportError(e instanceof Error ? e.message : String(e));
    } finally {
      setExporting(false);
    }
  }

  // ---------- stable callbacks for the pages (so a page only redraws when its own data changes) ----------
  const handlers = useRef({ addStroke, eraseStroke, eraseMarks: (ids: string[]) => void annotations.removeMany({ highlights: ids, drawings: [] }) });
  useLayoutEffect(() => {
    handlers.current = { addStroke, eraseStroke, eraseMarks: (ids: string[]) => void annotations.removeMany({ highlights: ids, drawings: [] }) };
  });
  const onStroke = useCallback((page: number, points: Point[]) => handlers.current.addStroke(page, points), []);
  const onEraseStroke = useCallback((id: string, pieces: Point[][]) => handlers.current.eraseStroke(id, pieces), []);
  const onEraseMarks = useCallback((ids: string[]) => handlers.current.eraseMarks(ids), []);

  // ---------- derived data for the pages ----------
  const highlightsByPage = useMemo(() => groupByPage(highlights), [highlights]);
  const drawingsByPage = useMemo(() => groupByPage(drawings), [drawings]);
  const markedPages = useMemo(() => new Set([...highlights, ...drawings].map((x) => x.page)), [highlights, drawings]);
  const activeHighlight = highlights.find((h) => h.id === activeMark?.id);
  const lostCount = useMemo(() => {
    const lost = (item: { page: number; start: number; end: number; quote: string; prefix: string; suffix: string }) => {
      const page = pages[item.page - 1];
      return item.quote !== "" && page !== undefined && resolveAnchor(page.text.text, item) === null;
    };
    return highlights.filter(lost).length;
  }, [highlights, pages]);

  function onDragOver(e: DragEvent) {
    if (Array.from(e.dataTransfer.types).includes("Files")) {
      e.preventDefault();
      setDragging(true);
    }
  }
  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) onImport(file);
  }

  const hasPages = pages.length > 0;
  const pageCount = active?.pageCount ?? pages.length;
  const lastLoaded = pages[pages.length - 1]?.page;
  const standIn = lastLoaded && pageCount > pages.length ? pageBox(lastLoaded.width, lastLoaded.height, scale) : null;
  const firstPage = pages[0]?.page;

  const notesPanel =
    notesOpen && hasPages ? (
      <NotesPanel
        layout={notesLayout}
        onLayout={setNotesLayout}
        text={notebook.text}
        ready={notebook.ready}
        saving={notebook.saving}
        onText={notebook.setText}
        caretRef={caretRef}
        focusRequest={focusRequest}
        onDownload={() => void exportAs("notes-pdf")}
        onClose={() => setNotesOpen(false)}
      />
    ) : null;

  return (
    <div className={`rd-root rd-tool-${tool}`} onDragOver={onDragOver} onDragLeave={() => setDragging(false)} onDrop={onDrop}>
      <Toolbar
        library={library}
        file={{
          name: active?.name ?? null,
          onImport,
          onOpenLink,
          onInfo: () => setInfoOpen(true),
          onRemove: () => active && onRemove(active.id),
        }}
        theme={theme}
        onTheme={setTheme}
        dark={dark}
        onTour={onTour}
        hasPages={hasPages}
        thumbsOpen={thumbsOpen}
        onThumbs={() => setThumbsOpen(!thumbsOpen)}
        jumpValue={jumpValue}
        pageCount={pageCount}
        currentPage={currentPage}
        onJumpValue={setJumpValue}
        onJump={jumpToTyped}
        tool={tool}
        onTool={chooseTool}
        color={color}
        tone={tone}
        onColor={setColor}
        eraserSize={eraserSize}
        onEraserSize={setEraserSize}
        onClearPage={() => clearMarks(currentPage)}
        onClearAll={() => clearMarks("all")}
        view={view}
        onView={setView}
        scale={scale * (pinch?.factor ?? 1)}
        fit={zoom === "fit"}
        onZoom={zoomTo}
        onZoomIn={() => zoomTo(stepScale(scale, 1))}
        onZoomOut={() => zoomTo(stepScale(scale, -1))}
        onFit={() => setZoom("fit")}
        notesOpen={notesOpen}
        hasNotes={notebook.text.trim() !== ""}
        onNotes={() => setNotesOpen(!notesOpen)}
        onExport={(format) => void exportAs(format)}
        exporting={exporting}
        search={{
          query,
          onQuery: (q) => {
            setQuery(q);
            setMatchIndex(0);
          },
          count: matches.length,
          index: matchIndex,
          onStep: (direction) => setMatchIndex((i) => stepMatch(i, direction, matches.length)),
        }}
        searchRef={findRef}
      />
      {infoOpen && active && firstPage && (
        <InfoPanel
          name={active.name}
          pageCount={pageCount}
          pageWidth={firstPage.width}
          pageHeight={firstPage.height}
          info={active.info}
          noteCount={notebook.text.trim() ? 1 : 0}
          markCount={highlights.length + drawings.length}
          onClose={() => setInfoOpen(false)}
        />
      )}
      {error && <IssueCard kind="open" message={error} onClose={onDismissError} onImport={onImport} onOpenLink={onOpenLink} />}
      {exportError && <IssueCard kind="download" message={exportError} onClose={() => setExportError(null)} />}
      {exporting && <p className="rd-warn" aria-live="polite">Preparing your download…</p>}
      {busy && (
        <p className="rd-busy" role="status">
          <span className="rd-spinner" aria-hidden="true" /> {busy}
        </p>
      )}
      {active && !active.complete && (
        <p className="rd-busy rd-busy--quiet" role="status">
          <span className="rd-spinner" aria-hidden="true" /> Reading pages… {pages.length.toLocaleString()} of {pageCount.toLocaleString()}
          {query.trim() ? " · search covers the pages read so far" : ""}
        </p>
      )}
      {lostCount > 0 && <p className="rd-warn">{lostCount} saved mark(s) could not be found in this text.</p>}

      <div className="rd-body">
        {thumbsOpen && hasPages && <Thumbnails pages={pages} currentPage={currentPage} markedPages={markedPages} onSelect={showPage} />}

        <main className={`rd-pages${dragging ? " rd-pages--drop" : ""}`} ref={rootRef} onMouseUp={onPointerUp} onKeyUp={() => tool === "select" && readSelection()} onScroll={onScroll}>
          <div
            className={view === "two" ? "rd-pages-inner rd-pages-inner--two" : "rd-pages-inner"}
            ref={innerRef}
            style={pinch ? { transform: `scale(${pinch.factor})`, transformOrigin: `${pinch.originX}px ${pinch.originY}px` } : undefined}
          >
            {!hasPages && (
              <div className="rd-empty">
                <p className="rd-empty-title">{busy ?? (loading ? "Opening…" : "Open something to read")}</p>
                {!loading && !busy && (
                  <p className="rd-empty-sub">
                    Open a PDF, Word document, web page or text — or paste a link, or drop a file here. Everything you mark stays on this device.
                  </p>
                )}
                {!loading && !busy && (
                  <p className="rd-empty-actions">
                    <button type="button" className="rd-open" onClick={onSample}>Try a sample paper</button>
                    <button type="button" className="rd-open" onClick={onTour}>Watch the intro</button>
                  </p>
                )}
              </div>
            )}
            {pages.map((loaded, i) => (
              <MemoPage
                key={`${active?.id}-${i + 1}`}
                loaded={loaded}
                number={i + 1}
                scale={scale}
                highlights={highlightsByPage.get(i + 1) ?? NO_HIGHLIGHTS}
                notes={NO_NOTES}
                drawings={drawingsByPage.get(i + 1) ?? NO_DRAWINGS}
                matches={matchesByPage.get(i + 1) ?? NO_MATCHES}
                currentMatch={current && current.page === i + 1 ? current : null}
                activeHighlightId={activeMark?.id ?? null}
                tool={tool}
                color={color}
                tone={tone}
                eraserRadius={ERASER_RADIUS[eraserSize]}
                onStroke={onStroke}
                onEraseStroke={onEraseStroke}
                onEraseMarks={onEraseMarks}
              />
            ))}
            {/* Pages not read yet: stand-ins of the right size, so scrolling and page jumps work at once. */}
            {standIn &&
              Array.from({ length: pageCount - pages.length }, (_, i) => {
                const n = pages.length + i + 1;
                return (
                  <div key={`wait-${n}`} className="rd-sheet" style={standIn}>
                    <div className="rd-page rd-page--waiting" data-page={n} style={standIn} />
                  </div>
                );
              })}
          </div>
        </main>

        {notesLayout === "docked" && notesPanel}
      </div>

      {notesLayout === "floating" && notesPanel}

      {pending && (
        <SelectionBar
          key={pending.pieces.map((p) => `${p.page}:${p.start}`).join("|")}
          pending={pending}
          color={color}
          tone={tone}
          define={define}
          onMark={(c, style) => void mark(pending.pieces, c, style)}
          onNote={() => quoteToNotes(pending.pieces)}
          onCopy={copySelection}
          onDismiss={dismissSelection}
        />
      )}

      {activeMark && activeHighlight && !pending && (
        <MarkBar
          color={activeHighlight.color}
          style={activeHighlight.style ?? "highlight"}
          tone={activeHighlight.tone ?? "light"}
          onTone={(t) => void annotations.updateHighlight(activeMark.id, { tone: t })}
          left={activeMark.left}
          top={activeMark.top}
          bottom={activeMark.bottom}
          onColor={(c) => void annotations.recolorHighlight(activeMark.id, c)}
          onStyle={(s) => void annotations.restyleHighlight(activeMark.id, s)}
          onNote={noteOnMark}
          onRemove={() => {
            void annotations.removeHighlight(activeMark.id);
            setActiveMark(null);
          }}
        />
      )}

    </div>
  );
}
