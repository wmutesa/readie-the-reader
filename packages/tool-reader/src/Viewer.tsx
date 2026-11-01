import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import { ArrowLeftRight, ChevronDown, ChevronUp, NotebookPen, PanelLeft, Search, StickyNote, ZoomIn, ZoomOut } from "lucide-react";
import { lineOf, makeAnchor, resolveAnchor, trimRange } from "@prime/pdf";
import type { Database, HighlightColor, HighlightRecord, NoteRecord, PrimeSchema } from "@prime/storage";
import { dictionary } from "./dictionary";
import { exportFileName, notesToMarkdown } from "./markdown";
import { NotesPanel } from "./NotesPanel";
import { PageView } from "./PageView";
import { findMatches, stepMatch, type Match } from "./search";
import { pageAtMiddle, scrollToCurrentMatch, scrollToOffset, scrollToPage } from "./scroll";
import { offsetFromPoint, selectionToPieces } from "./selection";
import { HighlightBar, SelectionBar } from "./SelectionBar";
import { installSelectionHelper } from "./selectionHelper";
import { SummaryOverlay } from "./SummaryOverlay";
import { Thumbnails } from "./Thumbnails";
import type { PendingSelection } from "./types";
import { useAnnotations } from "./useAnnotations";
import type { ActiveFile } from "./useDocument";
import { fitScale, MAX_SCALE, MIN_SCALE, stepScale } from "./zoom";

const NO_HIGHLIGHTS: HighlightRecord[] = [];
const NO_NOTES: NoteRecord[] = [];
const NO_MATCHES: Match[] = [];
const MemoPage = memo(PageView);
const define = (text: string) => dictionary.define(text);

function groupByPage<T extends { page: number }>(items: readonly T[]): Map<number, T[]> {
  const groups = new Map<number, T[]>();
  for (const item of items) groups.set(item.page, [...(groups.get(item.page) ?? []), item]);
  return groups;
}

interface ActiveHighlight {
  id: string;
  left: number;
  top: number;
  bottom: number;
}

/** A pinch in progress: the page is scaled with CSS for speed, then drawn again sharply when it ends. */
interface Pinch {
  factor: number;
  /** The point under the fingers, in the page column's own coordinates. */
  originX: number;
  originY: number;
  /** The same point, in the scroll area's visible coordinates. */
  viewX: number;
  viewY: number;
}

export interface ViewerProps {
  db: Database<PrimeSchema>;
  active: ActiveFile | null;
  loading: boolean;
  error: string | null;
  /** The document title menu (switch, import, remove), shown at the left of the toolbar. */
  library: ReactNode;
  onImport(file: File): void;
  onRememberPage(page: number): void;
}

/** Everything about the open PDF. Remount it (give it a new key) for another file. */
export function Viewer({ db, active, loading, error, library, onImport, onRememberPage }: ViewerProps) {
  const pages = useMemo(() => active?.pages ?? [], [active]);
  const annotations = useAnnotations(db, active?.id ?? null);
  const { highlights, notes, summaries } = annotations;

  // "fit" keeps the page filling the window; a number is a fixed zoom.
  const [zoom, setZoom] = useState<"fit" | number>("fit");
  const [availableWidth, setAvailableWidth] = useState(0);
  const [pinch, setPinch] = useState<Pinch | null>(null);
  const [pending, setPending] = useState<PendingSelection | null>(null);
  const [startWith, setStartWith] = useState<"bar" | "write">("bar");
  const [activeHighlight, setActiveHighlight] = useState<ActiveHighlight | null>(null);
  const [thumbsOpen, setThumbsOpen] = useState(true);
  const [notesOpen, setNotesOpen] = useState(true);
  const [summaryOpen, setSummaryOpen] = useState(false);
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
  const scrollAfterZoom = useRef<{ x: number; y: number; viewX: number; viewY: number; ratio: number } | null>(null);

  const widestPage = useMemo(() => pages.reduce((widest, p) => Math.max(widest, p.page.width), 0), [pages]);
  const scale = zoom === "fit" ? fitScale(availableWidth, widestPage, 0) : zoom;

  // ---------- go back to where the reader stopped ----------
  useEffect(() => {
    if (!active) return;
    const lastPage = active.lastPage;
    const frame = requestAnimationFrame(() => {
      scrollToPage(rootRef.current, lastPage);
      restoredRef.current = true;
    });
    return () => cancelAnimationFrame(frame);
  }, [active]);

  useEffect(() => {
    const root = rootRef.current;
    return root ? installSelectionHelper(root) : undefined;
  }, []);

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

  function jumpToTyped(e: React.FormEvent) {
    e.preventDefault();
    const n = Math.round(Number(jumpValue));
    if (n >= 1 && n <= pages.length) showPage(n);
    else setJumpValue(String(currentPage));
  }

  // ---------- zoom: buttons, ⌘+ ⌘− ⌘0, and trackpad pinch around the cursor ----------
  function zoomTo(next: number) {
    setZoom(Math.min(MAX_SCALE, Math.max(MIN_SCALE, next)));
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!(e.metaKey || e.ctrlKey) || pages.length === 0) return;
      const key = e.key.toLowerCase();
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
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pages.length, scale]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    function onWheel(e: WheelEvent) {
      // Trackpad pinch arrives as a wheel event with ctrlKey set; so does Ctrl + mouse wheel.
      if (!e.ctrlKey || !innerRef.current || !root) return;
      e.preventDefault();
      const inner = innerRef.current.getBoundingClientRect();
      const view = root.getBoundingClientRect();
      const current = pinchRef.current ?? {
        factor: 1,
        originX: e.clientX - inner.left,
        originY: e.clientY - inner.top,
        viewX: e.clientX - view.left,
        viewY: e.clientY - view.top,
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
        // Keep the point under the fingers in the same place once the page is drawn at the new size.
        scrollAfterZoom.current = { x: innerLeft + done.originX * ratio, y: innerTop + done.originY * ratio, viewX: done.viewX, viewY: done.viewY, ratio };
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

  // Measure the reading area, so Fit width follows the window and the pages rail.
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
    if (current) scrollToCurrentMatch(rootRef.current);
  }, [current]);

  // ---------- selection, and clicking a highlight ----------
  function readSelection() {
    const root = rootRef.current;
    const selection = window.getSelection();
    if (!root || !selection) return setPending(null);
    const pieces = selectionToPieces(root, selection).flatMap((piece) => {
      const loaded = pages[piece.page - 1];
      if (!loaded) return [];
      const trimmed = trimRange(loaded.text.text, piece.start, piece.end);
      if (trimmed.end <= trimmed.start) return [];
      return [{ ...trimmed, page: piece.page, quote: loaded.text.text.slice(trimmed.start, trimmed.end) }];
    });
    if (pieces.length === 0 || selection.rangeCount === 0) return setPending(null);
    const rect = selection.getRangeAt(0).getBoundingClientRect();
    setStartWith("bar");
    setPending({ pieces, left: rect.left + rect.width / 2, top: rect.top, bottom: rect.bottom });
  }

  function onPointerUp(e: React.MouseEvent) {
    const selection = window.getSelection();
    if (selection && !selection.isCollapsed) {
      setActiveHighlight(null);
      return readSelection();
    }
    setPending(null);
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
    setActiveHighlight(clicked ? { id: clicked.id, left: e.clientX, top: e.clientY - 14, bottom: e.clientY + 14 } : null);
  }

  function clearSelection() {
    window.getSelection()?.removeAllRanges();
    setPending(null);
  }

  async function highlight(color: HighlightColor) {
    if (!pending || !active) return;
    const created: HighlightRecord[] = pending.pieces.map((piece) => ({
      id: crypto.randomUUID(),
      fileId: active.id,
      page: piece.page,
      color,
      createdAt: Date.now(),
      ...makeAnchor(pages[piece.page - 1]?.text.text ?? "", piece.start, piece.end),
    }));
    clearSelection();
    await annotations.addHighlights(created);
  }

  async function saveNote(text: string) {
    const piece = pending?.pieces[0];
    if (!piece || !active) return;
    const pageText = pages[piece.page - 1]?.text.text ?? "";
    const now = Date.now();
    clearSelection();
    setNotesOpen(true);
    await annotations.addNote({
      id: crypto.randomUUID(),
      fileId: active.id,
      page: piece.page,
      kind: "note",
      text,
      ...makeAnchor(pageText, piece.start, piece.end),
      line: lineOf(pageText, piece.start) + 1,
      resolved: false,
      replies: [],
      createdAt: now,
      updatedAt: now,
    });
  }

  function noteOnHighlight() {
    const h = highlights.find((x) => x.id === activeHighlight?.id);
    const pageText = h ? pages[h.page - 1]?.text.text : undefined;
    const where = h && pageText !== undefined ? resolveAnchor(pageText, h) : null;
    if (!h || !where || !activeHighlight || pageText === undefined) return;
    setStartWith("write");
    setPending({
      pieces: [{ page: h.page, start: where.start, end: where.end, quote: pageText.slice(where.start, where.end) }],
      left: activeHighlight.left,
      top: activeHighlight.top,
      bottom: activeHighlight.bottom,
    });
    setActiveHighlight(null);
  }

  async function addPageNote(text: string) {
    if (!active) return;
    const now = Date.now();
    await annotations.addNote({
      id: crypto.randomUUID(), fileId: active.id, page: currentPage, kind: "note", text,
      start: 0, end: 0, quote: "", prefix: "", suffix: "", line: 0, resolved: false, replies: [], createdAt: now, updatedAt: now,
    });
  }

  function copySelection() {
    if (!pending) return;
    void navigator.clipboard?.writeText(pending.pieces.map((p) => p.quote).join("\n"));
    clearSelection();
  }

  function download() {
    if (!active) return;
    const markdown = notesToMarkdown({ fileName: active.name, notes, highlights, summaries });
    const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = exportFileName(active.name);
    link.click();
    URL.revokeObjectURL(url);
  }

  // ---------- derived data for the pages ----------
  const highlightsByPage = useMemo(() => groupByPage(highlights), [highlights]);
  const notesByPage = useMemo(() => groupByPage(notes), [notes]);
  const markedPages = useMemo(() => new Set(notes.map((n) => n.page)), [notes]);
  const activeColor = highlights.find((h) => h.id === activeHighlight?.id)?.color;
  const lostCount = useMemo(() => {
    const lost = (item: { page: number; start: number; end: number; quote: string; prefix: string; suffix: string }) => {
      const page = pages[item.page - 1];
      return item.quote !== "" && page !== undefined && resolveAnchor(page.text.text, item) === null;
    };
    return highlights.filter(lost).length + notes.filter(lost).length;
  }, [highlights, notes, pages]);

  // ---------- drop a PDF anywhere to import it ----------
  function onDragOver(e: DragEvent) {
    if (Array.from(e.dataTransfer.types).includes("Files")) {
      e.preventDefault();
      setDragging(true);
    }
  }
  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    const file = Array.from(e.dataTransfer.files).find((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
    if (file) onImport(file);
  }

  const hasPages = pages.length > 0;

  return (
    <div className="rd-root" onDragOver={onDragOver} onDragLeave={() => setDragging(false)} onDrop={onDrop}>
      <header className="rd-toolbar">
        <div className="rd-toolbar-group">
          {hasPages && (
            <button type="button" className="rd-icon" aria-label={thumbsOpen ? "Hide pages" : "Show pages"} aria-pressed={thumbsOpen} title="Pages" onClick={() => setThumbsOpen((v) => !v)}>
              <PanelLeft size={17} aria-hidden="true" />
            </button>
          )}
          {library}
        </div>

        {hasPages && (
          <>
            <form className="rd-jump" onSubmit={jumpToTyped}>
              <input inputMode="numeric" aria-label="Page" value={jumpValue} onChange={(e) => setJumpValue(e.target.value)} onFocus={(e) => e.target.select()} />
              <span className="rd-jump-total">/ {pages.length}</span>
            </form>

            <div className="rd-toolbar-group rd-toolbar-end">
              <div className="rd-segmented" role="group" aria-label="Zoom">
                <button type="button" className="rd-icon" aria-label="Zoom out" title="Zoom out (⌘−)" disabled={scale <= MIN_SCALE} onClick={() => zoomTo(stepScale(scale, -1))}>
                  <ZoomOut size={16} aria-hidden="true" />
                </button>
                <span className="rd-zoom-value" aria-live="polite">{Math.round(scale * (pinch?.factor ?? 1) * 100)}%</span>
                <button type="button" className="rd-icon" aria-label="Zoom in" title="Zoom in (⌘+)" disabled={scale >= MAX_SCALE} onClick={() => zoomTo(stepScale(scale, 1))}>
                  <ZoomIn size={16} aria-hidden="true" />
                </button>
                <button type="button" className="rd-icon" aria-label="Fit width" title="Fit width (⌘0)" aria-pressed={zoom === "fit"} onClick={() => setZoom("fit")}>
                  <ArrowLeftRight size={16} aria-hidden="true" />
                </button>
              </div>

              <button type="button" className="rd-icon rd-badged" aria-label="Notes" title="Notes" aria-pressed={notesOpen} onClick={() => setNotesOpen((v) => !v)}>
                <StickyNote size={17} aria-hidden="true" />
                {notes.length > 0 && <span className="rd-badge" aria-hidden="true">{notes.length}</span>}
              </button>
              <button type="button" className="rd-icon" aria-label="Add summary" title="Summary" onClick={() => setSummaryOpen(true)}>
                <NotebookPen size={17} aria-hidden="true" />
              </button>

              <form
                className="rd-search"
                role="search"
                onSubmit={(e) => {
                  e.preventDefault();
                  setMatchIndex((i) => stepMatch(i, 1, matches.length));
                }}
              >
                <Search size={14} aria-hidden="true" className="rd-search-icon" />
                <input
                  ref={findRef}
                  type="search"
                  aria-label="Find in document"
                  placeholder="Search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setMatchIndex(0);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setQuery("");
                    if (e.key === "Enter" && e.shiftKey) {
                      e.preventDefault();
                      setMatchIndex((i) => stepMatch(i, -1, matches.length));
                    }
                  }}
                />
                {query.trim() !== "" && (
                  <>
                    <span className="rd-find-count" aria-live="polite">{matches.length === 0 ? "No results" : `${matchIndex + 1} / ${matches.length}`}</span>
                    <button type="button" className="rd-icon rd-icon--small" aria-label="Previous match" disabled={matches.length === 0} onClick={() => setMatchIndex((i) => stepMatch(i, -1, matches.length))}>
                      <ChevronUp size={14} aria-hidden="true" />
                    </button>
                    <button type="button" className="rd-icon rd-icon--small" aria-label="Next match" disabled={matches.length === 0} onClick={() => setMatchIndex((i) => stepMatch(i, 1, matches.length))}>
                      <ChevronDown size={14} aria-hidden="true" />
                    </button>
                  </>
                )}
              </form>
            </div>
          </>
        )}
      </header>
      {error && <p role="alert" className="rd-error">{error}</p>}
      {lostCount > 0 && <p className="rd-warn">{lostCount} saved mark(s) could not be found in this text.</p>}

      <div className="rd-body">
        {thumbsOpen && hasPages && <Thumbnails pages={pages} currentPage={currentPage} markedPages={markedPages} onSelect={showPage} />}

        <main className={`rd-pages${dragging ? " rd-pages--drop" : ""}`} ref={rootRef} onMouseUp={onPointerUp} onKeyUp={readSelection} onScroll={onScroll}>
          <div
            className="rd-pages-inner"
            ref={innerRef}
            style={pinch ? { transform: `scale(${pinch.factor})`, transformOrigin: `${pinch.originX}px ${pinch.originY}px` } : undefined}
          >
            {!hasPages && (
              <div className="rd-empty">
                <p className="rd-empty-title">{loading ? "Opening…" : "Open a PDF to start reading"}</p>
                {!loading && <p className="rd-empty-sub">Use Open PDF, or drop a file here. Everything stays on this device.</p>}
              </div>
            )}
            {pages.map((loaded, i) => (
              <MemoPage
                key={`${active?.id}-${i + 1}`}
                loaded={loaded}
                number={i + 1}
                scale={scale}
                highlights={highlightsByPage.get(i + 1) ?? NO_HIGHLIGHTS}
                notes={notesByPage.get(i + 1) ?? NO_NOTES}
                matches={matchesByPage.get(i + 1) ?? NO_MATCHES}
                currentMatch={current && current.page === i + 1 ? current : null}
                activeHighlightId={activeHighlight?.id ?? null}
              />
            ))}
          </div>
        </main>
      </div>

      {notesOpen && hasPages && (
        <NotesPanel
          notes={notes}
          currentPage={currentPage}
          onShow={(page, start) => scrollToOffset(rootRef.current, page, start)}
          onAddPageNote={(text) => void addPageNote(text)}
          onEditNote={(id, text) => void annotations.editNote(id, text)}
          onRemoveNote={(id) => void annotations.removeNote(id)}
          onDownload={download}
          onClose={() => setNotesOpen(false)}
        />
      )}

      {pending && (
        <SelectionBar
          key={`${startWith}:${pending.pieces.map((p) => `${p.page}:${p.start}`).join("|")}`}
          pending={pending}
          startWith={startWith}
          define={define}
          onHighlight={(color) => void highlight(color)}
          onSaveNote={(text) => void saveNote(text)}
          onCopy={copySelection}
          onDismiss={clearSelection}
        />
      )}

      {activeHighlight && activeColor && !pending && (
        <HighlightBar
          color={activeColor}
          left={activeHighlight.left}
          top={activeHighlight.top}
          bottom={activeHighlight.bottom}
          onColor={(color) => void annotations.recolorHighlight(activeHighlight.id, color)}
          onNote={noteOnHighlight}
          onRemove={() => {
            void annotations.removeHighlight(activeHighlight.id);
            setActiveHighlight(null);
          }}
        />
      )}

      {active && (
        <SummaryOverlay
          open={summaryOpen}
          onClose={() => setSummaryOpen(false)}
          fileId={active.id}
          pageCount={pages.length}
          currentPage={currentPage}
          summaries={summaries}
          onSave={annotations.saveSummary}
        />
      )}
    </div>
  );
}
