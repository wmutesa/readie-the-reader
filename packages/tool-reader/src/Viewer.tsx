import { PanelRightOpen } from "lucide-react";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type DragEvent, type ReactNode } from "react";
import { makeAnchor, pageBox, resolveAnchor, trimRange } from "@readie/pdf";
import type { ColorTone, Database, DrawingRecord, HighlightColor, HighlightRecord, MarkupStyle, NoteRecord, ReadieSchema, ResearchPassage, ResearchRecord } from "@readie/storage";
import { dictionary } from "./dictionary";
import type { Point } from "./ink";
import { docTitle as baseName, notesDocx, notesMarkdown, notesPdf } from "./notesDoc";
import type { NotesEditorHandle, QuoteRequest } from "./NotesEditor";
import { PaperTranscript } from "./PaperTranscript";
import { ResearchSidebar } from "./ResearchSidebar";
import { ReaderCompanion, type CompanionView } from "./ReaderCompanion";
import { NotesPanel, type NotesLayout } from "./NotesPanel";
import { PageView } from "./PageView";
import { oneOf, usePref } from "./prefs";
import { findMatches, stepMatch, type Match } from "./search";
import { pageAtMiddle, scrollToCurrentMatch, scrollToPage } from "./scroll";
import { selectionToPieces } from "./selection";
import { SelectionBar } from "./SelectionBar";
import { installSelectionHelper } from "./selectionHelper";
import { Thumbnails } from "./Thumbnails";
import { InfoPanel, Toolbar, TOOL_KEYS, type ExportFormat } from "./Toolbar";
import { passageMarks, type PassageMark } from "./research";
import { ReaderFooter } from "./ReaderFooter";
import { IssueCard } from "./IssueCard";
import type { Theme } from "./MoreMenu";
import { ERASER_RADIUS, isColor, isDrawingTool, isEraserSize, isMarkupTool, isTone, isTool, STROKE_WIDTH, type EraserSize, type Tool } from "./tools";
import type { PendingSelection, SelectionPiece } from "./types";
import { useAnnotations } from "./useAnnotations";
import { useNotebook } from "./useNotebook";
import type { ActiveFile } from "./useDocument";
import { fitScale, MAX_SCALE, MIN_SCALE, stepScale } from "./zoom";
import { isNearFull, storageShare, useStorageFull } from "./storageFull";

const NO_HIGHLIGHTS: HighlightRecord[] = [];
const NO_NOTES: NoteRecord[] = [];
const NO_DRAWINGS: DrawingRecord[] = [];
const NO_PASSAGE_MARKS: PassageMark[] = [];
const RESEARCH_LAYOUT = "(min-width: 1180px)";

function subscribeToResearchLayout(notify: () => void) {
  const query = window.matchMedia?.(RESEARCH_LAYOUT);
  query?.addEventListener("change", notify);
  return () => query?.removeEventListener("change", notify);
}

function isResearchLayout() {
  return window.matchMedia?.(RESEARCH_LAYOUT).matches === true;
}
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
  db: Database<ReadieSchema>;
  temporary: boolean;
  workspace?: boolean;
  workspaceHeader?: ReactNode;
  workspaceHome?: ReactNode;
  onResearchEntry?(entry: string): Promise<void>;
  onInspect?(): void;
  research?: ResearchRecord;
  jump?: { page: number };
  onConnect?(passages: ResearchPassage[]): void;
  active: ActiveFile | null;
  loading: boolean;
  error: string | null;
  /** The Documents menu: the list of saved documents. */
  library: ReactNode;
  phone: boolean;
  hasBackup: boolean;
  onBackup(flush: () => Promise<boolean>): void;
  /** Shown while a link or file is being opened, e.g. "Opening link…". */
  busy: string | null;
  onImport(files: File[]): void;
  onOpenLink(url: string): void;
  onRemove(id: string): void;
  onRememberPage(page: number): void;
  /** Starts the guided tour. */
  onTour(): void;
  /** Opens the sample paper. */
  onSample(): void;
  /** Closes the "couldn't open" card. */
  onDismissError(): void;
  /** Light, dark or the system's choice (kept by the reader, shared by every part of it). */
  theme: Theme;
  /** The look on screen right now. */
  dark: boolean;
  onTheme(theme: Theme): void;
  /** Opens the notes folder dialog (desktop app). */
  onNotesFolder(): void;
}

/** Everything about the open PDF. Remount it (give it a new key) for another file. */
export function Viewer({ db, temporary, workspace, workspaceHeader, workspaceHome, onResearchEntry, onInspect, research, jump, onConnect, active, loading, error, library, phone, hasBackup, onBackup, busy, onImport, onOpenLink, onRemove, onRememberPage, onTour, onSample, onDismissError, theme, dark, onTheme, onNotesFolder }: ViewerProps) {
  const storageFull = useStorageFull();
  // How full the browser says Readie's space is; checked when a document opens and after each save.
  const [share, setShare] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    void storageShare().then((value) => live && setShare(value));
    return () => {
      live = false;
    };
  }, [active?.id, storageFull]);
  const pages = useMemo(() => active?.pages ?? [], [active]);
  const researchByPage = useMemo(() => groupByPage(passageMarks(research)), [research]);
  const phoneStart = phone && !active;
  const annotations = useAnnotations(db, active?.id ?? null, active?.marksVersion ?? 0);
  const { highlights, summaries, drawings } = annotations;
  const notebook = useNotebook(db, active?.id ?? null);

  const [tool, setTool] = usePref<Tool>("tool", "select", isTool);
  const [color, setColorPref] = usePref<HighlightColor>("color", "yellow", isColor);
  const [tone, setTone] = usePref<ColorTone>("tone", "light", isTone);
  const [eraserSize, setEraserSize] = usePref<EraserSize>("eraser-size", "medium", isEraserSize);
  const [view, setView] = usePref<"single" | "two">("view", "single", isView);
  const [notesLayout, setNotesLayout] = usePref<NotesLayout>("notes-layout", "docked", isLayout);
  const desktopNotes = usePref<boolean>("notes-open", true, isBool);
  const [researchOpen, setResearchOpen] = usePref<boolean>("workspace-research-open", true, isBool);
  const researchLayout = useSyncExternalStore(subscribeToResearchLayout, isResearchLayout);
  const showResearch = researchLayout && workspace && active && onInspect && onResearchEntry && researchOpen;
  const phoneNotes = usePref<boolean>("phone-notes-open", false, isBool);
  const [notesOpen, setNotesOpen] = phone ? phoneNotes : desktopNotes;
  const [companionView, setCompanionView] = useState<CompanionView>("Notes");
  const [textView, setTextView] = useState(false);
  const [textZoom, setTextZoom] = useState(1);
  const [thumbsOpen, setThumbsOpen] = usePref<boolean>("pages-open", !workspace, isBool);

  const [zoom, setZoom] = useState<"fit" | number>("fit");
  const [availableWidth, setAvailableWidth] = useState(0);
  const [pinch, setPinch] = useState<Pinch | null>(null);
  const [pending, setPending] = useState<PendingSelection | null>(null);
  const [quoteRequest, setQuoteRequest] = useState<QuoteRequest | null>(null);
  const [activeMark, setActiveMark] = useState<ActiveMark | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [jumpValue, setJumpValue] = useState("1");
  const [query, setQuery] = useState("");
  const [matchIndex, setMatchIndex] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [notesFormatHost, setNotesFormatHost] = useState<HTMLDivElement | null>(null);
  const notesEditor = useRef<NotesEditorHandle>(null);
  const [notesFocused, setNotesFocused] = useState(false);
  const [notesTool, setNotesTool] = useState<Tool>("select");
  const [notesZoom, setNotesZoom] = useState(1);
  const [notesSearch, setNotesSearch] = useState({ query: "", index: 0, count: 0 });
  const notesTarget = notesOpen && notesFocused && companionView === "Notes";

  const rootRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const findRef = useRef<HTMLInputElement>(null);
  const restoredRef = useRef(false);
  const frameRef = useRef(0);
  const pinchRef = useRef<Pinch | null>(null);
  const pinchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const scrollAfterZoom = useRef<{ x: number; y: number; viewX: number; viewY: number } | null>(null);

  const widestPage = useMemo(() => pages.reduce((widest, p) => Math.max(widest, p.page.width), 0), [pages]);
  // Two pages sit side by side as separate sheets, with a gap between them.
  const scale = zoom === "fit" ? fitScale(availableWidth - (workspace ? 40 : PAGES_PADDING), view === "two" ? widestPage * 2 : widestPage, view === "two" ? SPREAD_GAP : 0) : zoom;
  const padActive = isDrawingTool(tool) || tool === "eraser";

  // ---------- go back to where the reader stopped (once; the page may still be a stand-in) ----------
  const activeId = active?.id ?? null;
  const lastPageRef = useRef(active?.lastPage ?? 1);
  useEffect(() => {
    if (!activeId) return;
    const lastPage = lastPageRef.current;
    const frame = requestAnimationFrame(() => {
      if (lastPage > 1) scrollToPage(rootRef.current, lastPage);
      else rootRef.current?.scrollTo({ top: 0 });
      restoredRef.current = true;
    });
    return () => cancelAnimationFrame(frame);
  }, [activeId]);
  const completedJump = useRef<typeof jump>(undefined);
  useEffect(() => {
    if (!jump || completedJump.current === jump || pages.length < jump.page) return;
    const frame = requestAnimationFrame(() => {
      scrollToPage(rootRef.current, jump.page);
      completedJump.current = jump;
    });
    return () => cancelAnimationFrame(frame);
  }, [jump, pages.length]);

  useEffect(() => {
    const root = rootRef.current;
    return root ? installSelectionHelper(root) : undefined;
  }, []);

  // The document's name goes in the browser tab (the toolbar keeps only an icon for it).
  useEffect(() => {
    const previous = document.title;
    if (active) document.title = `${active.name.replace(/\.pdf$/i, "")} — Readie`;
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
      const root = rootRef.current;
      if (!root) return;
      const bounds = root.getBoundingClientRect();
      const page = pageAtMiddle(root, bounds.top + bounds.height / 2);
      setCurrentPage(page);
      setJumpValue(String(page));
      if (restoredRef.current) onRememberPage(page);
    });
  }

  function showPage(page: number) {
    scrollToPage(rootRef.current, page);
    setJumpValue(String(page));
  }

  function switchPaperView(next: boolean) {
    if (textView === next) return;
    dismissSelection();
    setNotesFocused(false);
    setTextView(next);
    requestAnimationFrame(() => scrollToPage(rootRef.current, currentPage));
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

  function stepZoom(direction: 1 | -1) {
    if (notesTarget) setNotesZoom(stepScale(notesZoom, direction));
    else if (textView) setTextZoom(stepScale(textZoom, direction));
    else zoomTo(stepScale(scale, direction));
  }

  function resetZoom() {
    if (notesTarget) setNotesZoom(1);
    else if (textView) setTextZoom(1);
    else setZoom("fit");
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
          stepZoom(1);
        } else if (key === "-") {
          e.preventDefault();
          stepZoom(-1);
        } else if (key === "0") {
          e.preventDefault();
          resetZoom();
        }
        return;
      }
      // An Esc already used by a menu, popover or card does not also switch tools.
      if (textView || e.altKey || e.defaultPrevented || isTyping(e.target)) return;
      if (key === "escape") chooseTool("select");
      else if (TOOL_KEYS[key]) chooseTool(TOOL_KEYS[key]);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Trackpad pinch (a wheel event with ctrlKey) zooms around the pointer.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || textView) return;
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
  }, [scale, textView]);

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
  }, [current, textView]);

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

  function onPointerUp() {
    if (textView || padActive) return;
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
    // A click on a mark does nothing: marks are changed or removed only with the tools (the eraser removes).
    closeBar();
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
    // The notes editor puts the quote where the caret was, then a fresh line to write on.
    if (!notesOpen) setNotesOpen(true);
    setCompanionView("Notes");
    setQuoteRequest({ quotes: pieces.map((p) => ({ quote: p.quote, page: p.page })), at: Date.now() });
    dismissSelection();
  }

  function copySelection() {
    if (!pending) return;
    void navigator.clipboard?.writeText(pending.pieces.map((p) => p.quote).join("\n"));
    dismissSelection();
  }

  function addStroke(page: number, points: Point[], strokeTool: "pen" | "marker") {
    if (!active) return;
    void annotations.addDrawing({
      id: crypto.randomUUID(), fileId: active.id, page, tool: strokeTool, color, tone, width: STROKE_WIDTH[strokeTool], points, createdAt: Date.now(),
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
      if (format === "notes-markdown") {
        const related = await Promise.all((research?.resources ?? []).map((id) => db.collection("fileInfo").get(id)));
        const markdown = notesMarkdown(input, research, related.flatMap((file) => file ? [file.name] : []));
        return saveFile(new TextEncoder().encode(markdown), `${base} - notes.md`, "text/markdown");
      }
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
  const onStroke = useCallback((page: number, points: Point[], strokeTool: "pen" | "marker") => handlers.current.addStroke(page, points, strokeTool), []);
  const onEraseStroke = useCallback((id: string, pieces: Point[][]) => handlers.current.eraseStroke(id, pieces), []);
  const onEraseMarks = useCallback((ids: string[]) => handlers.current.eraseMarks(ids), []);

  // ---------- derived data for the pages ----------
  const highlightsByPage = useMemo(() => groupByPage(highlights), [highlights]);
  const drawingsByPage = useMemo(() => groupByPage(drawings), [drawings]);
  const markedPages = useMemo(() => new Set([...highlights, ...drawings].map((x) => x.page)), [highlights, drawings]);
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
    const files = Array.from(e.dataTransfer.files);
    if (files.length) onImport(files);
  }

  const hasPages = pages.length > 0;
  const pageCount = active?.pageCount ?? pages.length;
  const lastLoaded = pages[pages.length - 1]?.page;
  const standIn = lastLoaded && pageCount > pages.length ? pageBox(lastLoaded.width, lastLoaded.height, scale) : null;
  const firstPage = pages[0]?.page;
  const inkPages = useMemo(() => [...drawingsByPage.keys()].sort((a, b) => a - b), [drawingsByPage]);

  const notesPanel =
    notesOpen && hasPages ? (
      <NotesPanel
        companion={onInspect ? {
          view: companionView,
          onView: (next) => { setNotesFocused(false); setCompanionView(next); },
          contents: companionView !== "Notes" && <ReaderCompanion view={companionView} highlights={highlights} drawingPages={inkPages} research={research} onPage={showPage} onInspect={onInspect} />,
        } : undefined}
        designWidth={!!workspace}
        compactTools={!!showResearch && notesLayout === "docked"}
        showFooter={!workspace}
        formatHost={notesFormatHost}
        editorRef={notesEditor}
        onEditorFocus={() => setNotesFocused(true)}
        zoom={notesZoom}
        layout={notesLayout}
        onLayout={setNotesLayout}
        text={notebook.text}
        ready={notebook.ready}
        saving={notebook.saving}
        onText={notebook.setText}
        quoteRequest={quoteRequest}
        onDownload={() => void exportAs("notes-pdf")}
        onClose={() => { setNotesFocused(false); setNotesOpen(false); }}
      />
    ) : null;

  return (
    <div className={`rd-root rd-tool-${textView ? "select" : tool}${workspace ? " rd-reference-reader" : ""}${workspaceHome && !active ? " rd-reference-home" : ""}`} onDragOver={onDragOver} onDragLeave={() => setDragging(false)} onDrop={onDrop}>
      <div className="rd-reading-main">
      {workspaceHeader}
      <Toolbar
        home={!!workspaceHome && !active}
        library={phoneStart || (workspaceHome && !active) ? null : library}
        documentView={workspace && (!phone || textView) && hasPages ? (
          <div className="rd-document-view" role="group" aria-label="Document view">
            <button type="button" aria-label="Paper" aria-pressed={!textView} onClick={() => switchPaperView(false)}>PDF</button>
            <button type="button" aria-pressed={textView} onClick={() => switchPaperView(true)}>Plain text</button>
          </div>
        ) : undefined}
        researchToggle={workspace && active && !researchOpen ? <button type="button" className="rd-icon rd-show-research" aria-label="Show document research" onClick={() => setResearchOpen(true)}><PanelRightOpen size={16} /></button> : undefined}
        notesFormatHost={setNotesFormatHost}
        onBackup={hasBackup ? () => onBackup(notebook.flush) : undefined}
        file={{
          name: active?.name ?? null,
          onImport,
          onOpenLink,
          onInfo: () => setInfoOpen(true),
          onRemove: () => active && onRemove(active.id),
        }}
        theme={theme}
        onTheme={onTheme}
        dark={dark}
        onTour={onTour}
        onNotesFolder={onNotesFolder}
        hasPages={hasPages}
        textView={textView}
        thumbsOpen={thumbsOpen}
        onThumbs={() => setThumbsOpen(!thumbsOpen)}
        jumpValue={jumpValue}
        pageCount={pageCount}
        currentPage={currentPage}
        onJumpValue={setJumpValue}
        onJump={jumpToTyped}
        tool={notesTarget ? notesTool : tool}
        onTool={(next) => {
          const editor = notesEditor.current;
          if (notesTarget && editor?.hasSelection()) {
            setNotesTool(next);
            editor.markup(next, color, tone);
          } else {
            setNotesFocused(false);
            chooseTool(next);
          }
        }}
        color={color}
        tone={tone}
        onColor={(next, nextTone) => {
          setColor(next, nextTone);
          const editor = notesEditor.current;
          if (notesTarget && editor?.hasSelection()) editor.markup(notesTool === "pen" ? "pen" : "highlight", next, nextTone);
        }}
        eraserSize={eraserSize}
        onEraserSize={setEraserSize}
        onClearPage={() => clearMarks(currentPage)}
        onClearAll={() => clearMarks("all")}
        view={view}
        onView={setView}
        scale={notesTarget ? notesZoom : textView ? textZoom : scale * (pinch?.factor ?? 1)}
        fit={notesTarget ? notesZoom === 1 : textView ? textZoom === 1 : zoom === "fit"}
        onZoom={notesTarget ? setNotesZoom : textView ? setTextZoom : zoomTo}
        onZoomIn={() => stepZoom(1)}
        onZoomOut={() => stepZoom(-1)}
        onFit={resetZoom}
        notesTarget={notesTarget}
        notesOpen={notesOpen}
        hasNotes={notebook.text.trim() !== ""}
        onNotes={() => { setNotesFocused(false); setNotesOpen(!notesOpen); }}
        onExport={(format) => void exportAs(format)}
        exporting={exporting}
        search={notesTarget ? {
          ...notesSearch,
          onQuery: (q) => setNotesSearch({ query: q, index: 0, count: notesEditor.current?.find(q, 0) ?? 0 }),
          onStep: (direction) => {
            const index = stepMatch(notesSearch.index, direction, notesSearch.count);
            const count = notesEditor.current?.find(notesSearch.query, index) ?? 0;
            setNotesSearch({ ...notesSearch, index, count });
          },
        } : {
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
      <div className="rd-reader-notices">
      {infoOpen && active && firstPage && (
        <InfoPanel
          name={active.name}
          pageCount={pageCount}
          pageWidth={firstPage.width}
          pageHeight={firstPage.height}
          info={active.info}
          activePage={pages[currentPage - 1]?.page}
          noteCount={notebook.text.trim() ? 1 : 0}
          markCount={highlights.length + drawings.length}
          onClose={() => setInfoOpen(false)}
        />
      )}
      {error && <IssueCard kind="open" message={error} onClose={onDismissError} onImport={(file) => onImport([file])} onOpenLink={onOpenLink} />}
      {exportError && <IssueCard kind="download" message={exportError} onClose={() => setExportError(null)} />}
      {temporary && (
        <p className="rd-warn" role="status">
          Browser storage is unavailable. Files and notes are temporary in this tab. Use More → Download library backup before closing or reloading.
        </p>
      )}
      {exporting && <p className="rd-warn" aria-live="polite">Preparing your download…</p>}
      {busy && (
        // While a document opens, a card in the middle of the screen says what is happening.
        <div className="rd-busy-backdrop">
          <div className="rd-busy-card" role="status" aria-live="polite">
            <span className="rd-spinner rd-spinner--large" aria-hidden="true" />
            <p>{busy}</p>
          </div>
        </div>
      )}
      {active && !active.complete && (
        <p className="rd-busy rd-busy--quiet" role="status">
          <span className="rd-spinner" aria-hidden="true" /> Reading pages… {pages.length.toLocaleString()} of {pageCount.toLocaleString()}
          {query.trim() ? " · search covers the pages read so far" : ""}
        </p>
      )}
      {!storageFull && isNearFull(share) && (
        <p className="rd-warn" role="status">
          Storage on this device is {Math.round((share ?? 0) * 100)}% full. Export or remove what you no longer need before it fills up.
        </p>
      )}
      {storageFull && (
        <p className="rd-warn" role="alert">
          Storage on this device is full, so new notes and marks may not be saved. Remove a document or export your notes.
        </p>
      )}
      {lostCount > 0 && <p className="rd-warn">{lostCount} saved mark(s) could not be found in this text.</p>}

      </div>
      <div className="rd-body">
        <div className="rd-reading-canvas">
        {!textView && thumbsOpen && hasPages && <Thumbnails pages={pages} currentPage={currentPage} markedPages={markedPages} onSelect={showPage} />}

        <main className={`rd-pages${dragging ? " rd-pages--drop" : ""}`} aria-label={active ? baseName(active.name) : undefined} ref={rootRef} onPointerDown={() => { setNotesFocused(false); }} onMouseUp={onPointerUp} onKeyUp={() => !textView && tool === "select" && readSelection()} onScroll={onScroll}>
          {textView ? (
            <div className="rd-transcript" style={{ fontSize: `${textZoom}em` }}>
              {pages.map(({ text }, index) => (
                <PaperTranscript key={index} number={index + 1} text={text.text} matches={matchesByPage.get(index + 1) ?? NO_MATCHES} current={current} />
              ))}
            </div>
          ) : <div
            className={view === "two" ? "rd-pages-inner rd-pages-inner--two" : "rd-pages-inner"}
            ref={innerRef}
            style={pinch ? { transform: `scale(${pinch.factor})`, transformOrigin: `${pinch.originX}px ${pinch.originY}px` } : undefined}
          >
            {!hasPages && !loading && !busy && workspaceHome}
            {!hasPages && (!workspaceHome || loading || busy) && (
              <div className={phoneStart ? "rd-empty rd-empty--phone" : "rd-empty"}>
                <p className="rd-empty-title">{busy ?? (loading ? "Opening…" : "Open something to read")}</p>
                {!loading && !busy && (
                  <p className="rd-empty-sub">
                    {phoneStart ? "Open a PDF, Word document, web page or text." : "Open a PDF, Word document, web page or text. Your library lives in this browser. Clearing site data can delete it, so keep a library backup."}
                  </p>
                )}
                {phoneStart && !loading && !busy && library}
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
                passageMarks={researchByPage.get(i + 1) ?? NO_PASSAGE_MARKS}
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
          </div>}
        </main>

        </div>
        {notesLayout === "docked" && notesPanel}
      </div>

      {hasPages && !workspace && (
        <ReaderFooter
          page={currentPage}
          pageCount={pageCount}
          savingNotes={notebook.saving}
          temporary={temporary}
          storageFull={storageFull}
          onBackup={hasBackup ? () => onBackup(notebook.flush) : undefined}
          onPage={showPage}
        />
      )}

      </div>
      {showResearch && (
        <ResearchSidebar document={baseName(active.name)} record={research} onInspect={onInspect}
          onClose={() => setResearchOpen(false)} onPage={showPage} onAdd={onResearchEntry} />
      )}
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
          onConnect={onConnect && (() => {
            const passages = pending.pieces.flatMap(({ page, start, end }) => {
              const text = pages[page - 1]?.text.text;
              return text ? [{ id: crypto.randomUUID(), page, ...makeAnchor(text, start, end) }] : [];
            });
            if (passages.length) onConnect(passages);
            dismissSelection();
          })}
          onCopy={copySelection}
          onDismiss={dismissSelection}
        />
      )}


    </div>
  );
}
