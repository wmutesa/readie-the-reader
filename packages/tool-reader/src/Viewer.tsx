import { memo, useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import { lineOf, makeAnchor, resolveAnchor, trimRange } from "@prime/pdf";
import type { Database, HighlightColor, HighlightRecord, NoteKind, NoteRecord, PrimeSchema } from "@prime/storage";
import type { CommentActions } from "./CommentCards";
import { exportFileName, notesToMarkdown } from "./markdown";
import { MARGIN_SPACE, PageView } from "./PageView";
import { findMatches, stepMatch, type Match } from "./search";
import { pageAtMiddle, scrollToCurrentMatch, scrollToOffset, scrollToPage } from "./scroll";
import { selectionToPieces } from "./selection";
import { SelectionBar } from "./SelectionBar";
import { Sidebar, type SidebarTab } from "./Sidebar";
import { SummaryOverlay } from "./SummaryOverlay";
import { Thumbnails } from "./Thumbnails";
import type { PendingSelection } from "./types";
import { fitScale, MAX_SCALE, MIN_SCALE, stepScale } from "./zoom";
import { useAnnotations } from "./useAnnotations";
import type { ActiveFile } from "./useDocument";

const NO_HIGHLIGHTS: HighlightRecord[] = [];
const NO_NOTES: NoteRecord[] = [];
const NO_MATCHES: Match[] = [];

const MemoPage = memo(PageView);

function groupByPage<T extends { page: number }>(items: readonly T[]): Map<number, T[]> {
  const groups = new Map<number, T[]>();
  for (const item of items) groups.set(item.page, [...(groups.get(item.page) ?? []), item]);
  return groups;
}

export interface ViewerProps {
  db: Database<PrimeSchema>;
  active: ActiveFile | null;
  loading: boolean;
  error: string | null;
  /** The import / open / remove controls, shown at the left of the header. */
  library: ReactNode;
  onImport(file: File): void;
  onRememberPage(page: number): void;
}

/** Everything about the open PDF. Remount it (give it a new key) for another file. */
export function Viewer({ db, active, loading, error, library, onImport, onRememberPage }: ViewerProps) {
  const pages = useMemo(() => active?.pages ?? [], [active]);
  const annotations = useAnnotations(db, active?.id ?? null);
  const { highlights, notes, summaries, setResolved, addReply, removeNote } = annotations;

  // "fit" keeps the page filling the window; a number is a fixed zoom chosen with + and −.
  const [zoom, setZoom] = useState<"fit" | number>("fit");
  const [availableWidth, setAvailableWidth] = useState(0);
  const [pending, setPending] = useState<PendingSelection | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [thumbsOpen, setThumbsOpen] = useState(true);
  const [tab, setTab] = useState<SidebarTab>("notes");
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [jumpValue, setJumpValue] = useState("1");
  const [query, setQuery] = useState("");
  const [matchIndex, setMatchIndex] = useState(0);
  const [dragging, setDragging] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const findRef = useRef<HTMLInputElement>(null);
  const restoredRef = useRef(false);
  const frameRef = useRef(0);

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

  // ---------- find in document ----------
  const matches = useMemo(() => findMatches(pages.map((p) => p.text.text), query), [pages, query]);
  const current = matches[matchIndex] ?? null;
  const matchesByPage = useMemo(() => groupByPage(matches), [matches]);

  useEffect(() => {
    if (current) scrollToCurrentMatch(rootRef.current);
  }, [current]);

  // Ctrl/⌘+F searches the PDF instead of the browser page.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f" && pages.length > 0) {
        e.preventDefault();
        findRef.current?.focus();
        findRef.current?.select();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pages.length]);

  // Measure the reading area, so Fit width follows the window (and the sidebars opening and closing).
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setAvailableWidth(entry ? entry.contentRect.width : 0));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // ---------- selection ----------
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
    setPending({ pieces, left: rect.left + rect.width / 2, top: rect.top, bottom: rect.bottom });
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

  async function saveNote(kind: NoteKind, text: string) {
    const piece = pending?.pieces[0];
    if (!piece || !active) return;
    const pageText = pages[piece.page - 1]?.text.text ?? "";
    const now = Date.now();
    const record: NoteRecord = {
      id: crypto.randomUUID(),
      fileId: active.id,
      page: piece.page,
      kind,
      text,
      ...makeAnchor(pageText, piece.start, piece.end),
      line: lineOf(pageText, piece.start) + 1,
      resolved: false,
      replies: [],
      createdAt: now,
      updatedAt: now,
    };
    clearSelection();
    await annotations.addNote(record);
    // A comment is shown in the margin; a note goes to the list.
    setTab(kind === "comment" ? "comments" : "notes");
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
  const commentActions: CommentActions = useMemo(
    () => ({
      resolve: (id, resolved) => void setResolved(id, resolved),
      reply: (id, text) => void addReply(id, text),
      remove: (id) => void removeNote(id),
    }),
    [setResolved, addReply, removeNote],
  );
  const hasComments = notes.some((n) => n.kind === "comment");
  const lostCount = useMemo(() => {
    const lost = (item: { page: number; start: number; end: number; quote: string; prefix: string; suffix: string }) => {
      const page = pages[item.page - 1];
      return item.quote !== "" && page !== undefined && resolveAnchor(page.text.text, item) === null;
    };
    return highlights.filter(lost).length + notes.filter(lost).length;
  }, [highlights, notes, pages]);

  const widestPage = useMemo(() => pages.reduce((widest, p) => Math.max(widest, p.page.width), 0), [pages]);
  const scale = zoom === "fit" ? fitScale(availableWidth, widestPage, hasComments ? MARGIN_SPACE : 0) : zoom;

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

  return (
    <div className="rd-root" onDragOver={onDragOver} onDragLeave={() => setDragging(false)} onDrop={onDrop}>
      <header className="rd-header">
        {library}
        {pages.length > 0 && (
          <>
            <button type="button" className="rd-toggle" aria-pressed={thumbsOpen} onClick={() => setThumbsOpen((v) => !v)}>Pages</button>
            <form
              className="rd-find"
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                setMatchIndex((i) => stepMatch(i, 1, matches.length));
              }}
            >
              <input
                ref={findRef}
                type="search"
                aria-label="Find in document"
                placeholder="Find in document"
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
                <span className="rd-find-count" aria-live="polite">{matches.length === 0 ? "No results" : `${matchIndex + 1} / ${matches.length}`}</span>
              )}
              <button type="button" aria-label="Previous match" disabled={matches.length === 0} onClick={() => setMatchIndex((i) => stepMatch(i, -1, matches.length))}>↑</button>
              <button type="button" aria-label="Next match" disabled={matches.length === 0} onClick={() => setMatchIndex((i) => stepMatch(i, 1, matches.length))}>↓</button>
            </form>
            <form className="rd-jump" onSubmit={jumpToTyped}>
              <label>
                Page
                <input inputMode="numeric" value={jumpValue} onChange={(e) => setJumpValue(e.target.value)} aria-describedby="rd-of" />
              </label>
              <span id="rd-of">of {pages.length}</span>
            </form>
            <div className="rd-zoom" role="group" aria-label="Zoom">
              <button type="button" aria-label="Zoom out" disabled={scale <= MIN_SCALE} onClick={() => setZoom(stepScale(scale, -1))}>−</button>
              <span aria-live="polite">{Math.round(scale * 100)}%</span>
              <button type="button" aria-label="Zoom in" disabled={scale >= MAX_SCALE} onClick={() => setZoom(stepScale(scale, 1))}>+</button>
              <button type="button" className="rd-toggle" aria-pressed={zoom === "fit"} onClick={() => setZoom("fit")}>Fit width</button>
            </div>
          </>
        )}
        {lostCount > 0 && <span className="rd-warn">{lostCount} saved mark(s) not found in this text</span>}
      </header>
      {error && <p role="alert" className="rd-error">{error}</p>}

      <div className="rd-body">
        {thumbsOpen && pages.length > 0 && <Thumbnails pages={pages} currentPage={currentPage} markedPages={markedPages} onSelect={showPage} />}

        <div
          className={`rd-pages${dragging ? " rd-pages--drop" : ""}`}
          ref={rootRef}
          onMouseUp={readSelection}
          onKeyUp={readSelection}
          onScroll={onScroll}
        >
          {pages.length === 0 && (
            <p className="rd-empty">{loading ? "Opening…" : "Import a PDF to start reading, or drop one here."}</p>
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
              comments={commentActions}
              reserveMargin={hasComments}
            />
          ))}
        </div>

        {pages.length > 0 &&
          (sidebarOpen ? (
            <Sidebar
              tab={tab}
              onTab={setTab}
              onCollapse={() => setSidebarOpen(false)}
              currentPage={currentPage}
              pageCount={pages.length}
              notes={notes}
              highlights={highlights}
              onShow={(page, start) => scrollToOffset(rootRef.current, page, start)}
              onAddPageNote={(text) => void addPageNote(text)}
              onEditNote={(id, text) => void annotations.editNote(id, text)}
              onRemoveNote={(id) => void annotations.removeNote(id)}
              onRemoveHighlight={(id) => void annotations.removeHighlight(id)}
              onDownload={download}
              onAddSummary={() => setSummaryOpen(true)}
            />
          ) : (
            <button type="button" className="rd-sidebar-open" aria-label="Show sidebar" onClick={() => setSidebarOpen(true)}>‹</button>
          ))}
      </div>

      {pending && (
        <SelectionBar
          key={pending.pieces.map((p) => `${p.page}:${p.start}`).join("|")}
          pending={pending}
          onHighlight={(color) => void highlight(color)}
          onSaveNote={(kind, text) => void saveNote(kind, text)}
          onCopy={copySelection}
          onDismiss={clearSelection}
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
