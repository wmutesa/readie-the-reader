import { useEffect, useRef, useState, type ReactNode } from "react";
import { StrikeIcon, UnderlineIcon } from "./icons";
import { EXPORTS, MoreMenu, type ExportFormat, type FileActions, type Theme } from "./MoreMenu";
import { webAddress } from "./webSource";
import { usePopover } from "./popover";
import { usePref } from "./prefs";
import { isDesktop, isMacApp, isWindowsApp, windowAction } from "@readie/desktop";

export { usePopover };
export type { ExportFormat };
import {
  Brush, Check, ChevronDown, ChevronUp, Columns2, Download, Eraser, Highlighter, Minus, MousePointer2,
  FileText, PanelLeft, PenLine, RectangleVertical, Search, Square, StickyNote, X, ZoomIn, ZoomOut,
} from "lucide-react";
import type { PdfPage } from "@readie/pdf";
import type { ColorTone, HighlightColor } from "@readie/storage";
import { ALL_COLORS, HIGHLIGHT_COLOR_NAMES, HIGHLIGHT_COLORS, INK_COLORS, STRONG_COLORS } from "./colors";
import type { EraserSize, Tool } from "./tools";
import type { DocumentInfo } from "./useDocument";
import { MAX_SCALE, MIN_SCALE, SCALE_STEPS } from "./zoom";

const TOOL_BUTTONS: { tool: Tool; label: string; icon: ReactNode; key: string }[] = [
  { tool: "select", label: "Select text", icon: <MousePointer2 size={17} />, key: "V" },
  { tool: "highlight", label: "Highlight", icon: <Highlighter size={17} />, key: "H" },
  { tool: "underline", label: "Underline", icon: <UnderlineIcon size={17} />, key: "U" },
  { tool: "strike", label: "Strike through", icon: <StrikeIcon size={17} />, key: "S" },
  { tool: "pen", label: "Pen", icon: <PenLine size={17} />, key: "P" },
  { tool: "marker", label: "Marker", icon: <Brush size={17} />, key: "M" },
  { tool: "eraser", label: "Eraser", icon: <Eraser size={17} />, key: "E" },
];

export const TOOL_KEYS: Record<string, Tool> = Object.fromEntries(TOOL_BUTTONS.map((b) => [b.key.toLowerCase(), b.tool]));

/**
 * One palette: nine hues in a light and a strong tone, plus white and black. Every color works with
 * every tool (highlight, underline, strike-through, pen, marker).
 * In dark mode the page is inverted, so "white" and "black" swap what is stored, and the swatch always
 * shows the color you will actually see.
 */
function ColorPicker({ color, tone, onColor, dark }: { color: HighlightColor; tone: ColorTone; onColor(color: HighlightColor, tone: ColorTone): void; dark: boolean }) {
  const { open, setOpen, ref } = usePopover();
  const stored = (c: HighlightColor): HighlightColor => (dark && c === "white" ? "black" : dark && c === "black" ? "white" : c);
  const seen = stored; // the same swap, the other way round
  const hex = (c: HighlightColor, t: ColorTone) => (c === "black" ? "#000000" : c === "white" ? "#FFFFFF" : t === "strong" ? STRONG_COLORS[c] : HIGHLIGHT_COLORS[c]);
  const swatch = (c: HighlightColor, t: ColorTone) => {
    const s = stored(c);
    const plain = c === "black" || c === "white";
    return (
      <button
        key={`${t}-${c}`}
        type="button"
        role="radio"
        aria-checked={s === color && (plain || t === tone)}
        aria-label={plain ? c : `${t} ${c}`}
        title={plain ? (c === "white" ? "White" : "Black") : `${t === "strong" ? "Strong" : "Light"} ${c}`}
        className={plain ? "rd-swatch rd-swatch--plain" : "rd-swatch"}
        style={{ background: hex(c, t) }}
        onClick={() => {
          onColor(s, plain ? "strong" : t);
          setOpen(false);
        }}
      />
    );
  };
  const visible = seen(color);
  const shown = hex(visible, tone);
  return (
    <div className="rd-popover-anchor" ref={ref}>
      <button type="button" className="rd-color-button" aria-label={`Color: ${visible === "black" || visible === "white" ? visible : `${tone} ${color}`}`} title="Color" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="rd-color-dot" style={{ background: shown, boxShadow: `inset 0 0 0 1.5px ${visible === "white" ? "#C7C7CC" : visible === "black" ? "#000" : INK_COLORS[color]}` }} />
      </button>
      {open && (
        <div className="rd-popover rd-colors-pop" role="radiogroup" aria-label="Markup color">
          <p className="rd-pop-label">Light</p>
          <div className="rd-color-row">
            {HIGHLIGHT_COLOR_NAMES.map((c) => swatch(c, "light"))}
            {swatch("white", "light")}
          </div>
          <p className="rd-pop-label">Strong</p>
          <div className="rd-color-row">
            {HIGHLIGHT_COLOR_NAMES.map((c) => swatch(c, "strong"))}
            {swatch("black", "strong")}
          </div>
        </div>
      )}
    </div>
  );
}

function EraserOptions({ size, onSize, onClearPage, onClearAll, page }: { size: EraserSize; onSize(s: EraserSize): void; onClearPage(): void; onClearAll(): void; page: number }) {
  const { open, setOpen, ref } = usePopover();
  const [confirm, setConfirm] = useState<"page" | "all" | null>(null);
  return (
    <div className="rd-popover-anchor" ref={ref}>
      <button
        type="button"
        className="rd-color-button"
        aria-label="Eraser options"
        title="Eraser options"
        aria-expanded={open}
        onClick={() => {
          setConfirm(null);
          setOpen(!open);
        }}
      >
        <Eraser size={15} aria-hidden="true" />
      </button>
      {open && (
        <div className="rd-popover rd-eraser-pop" role="dialog" aria-label="Eraser options">
          <p className="rd-pop-label">Rub out where the eraser passes</p>
          <div className="rd-size-row" role="radiogroup" aria-label="Eraser size">
            {(["small", "medium", "large"] as const).map((s) => (
              <button key={s} type="button" role="radio" aria-checked={size === s} aria-label={`${s} eraser`} title={s} onClick={() => onSize(s)}>
                <span className={`rd-size-dot rd-size-dot--${s}`} aria-hidden="true" />
              </button>
            ))}
          </div>
          <p className="rd-pop-hint">Cuts pen and marker strokes where it passes, and removes highlights and lines it touches. Notes are kept.</p>
          <div className="rd-menu-sep" role="separator" />
          <p className="rd-pop-label">Clean all</p>
          <div className="rd-clear-row">
            <button
              type="button"
              className={confirm === "page" ? "rd-danger-fill" : undefined}
              onClick={() => {
                if (confirm !== "page") return setConfirm("page");
                onClearPage();
                setConfirm(null);
                setOpen(false);
              }}
            >
              {confirm === "page" ? `Clear page ${page}?` : "Clear this page"}
            </button>
            <button
              type="button"
              className={confirm === "all" ? "rd-danger-fill" : undefined}
              onClick={() => {
                if (confirm !== "all") return setConfirm("all");
                onClearAll();
                setConfirm(null);
                setOpen(false);
              }}
            >
              {confirm === "all" ? "Clear every page?" : "Clear all pages"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ZoomMenu({ scale, fit, view, textView, onZoom, onFit, onView }: { scale: number; fit: boolean; textView?: boolean; view: "single" | "two"; onZoom(scale: number): void; onFit(): void; onView(view: "single" | "two"): void }) {
  const { open, setOpen, ref } = usePopover();
  const pick = (fn: () => void) => () => {
    fn();
    setOpen(false);
  };
  return (
    <div className="rd-popover-anchor" ref={ref}>
      <button type="button" className="rd-zoom-value" aria-label="Zoom and layout" aria-haspopup="menu" aria-expanded={open} title="Zoom and page layout" onClick={() => setOpen(!open)}>
        {Math.round(scale * 100)}%
      </button>
      {open && (
        <div className="rd-menu rd-menu--right" role="menu" aria-label="Zoom and layout">
          <button type="button" role="menuitemradio" aria-checked={fit} onClick={pick(onFit)}>
            <span className="rd-menu-check">{fit && <Check size={14} aria-hidden="true" />}</span>{textView ? "Default text size" : "Fit width"}
          </button>
          {SCALE_STEPS.map((s) => (
            <button key={s} type="button" role="menuitemradio" aria-checked={!fit && Math.abs(scale - s) < 0.005} onClick={pick(() => onZoom(s))}>
              <span className="rd-menu-check">{!fit && Math.abs(scale - s) < 0.005 && <Check size={14} aria-hidden="true" />}</span>
              {Math.round(s * 100)}%
            </button>
          ))}
          {!textView && <>
            <div className="rd-menu-sep" role="separator" />
            <button type="button" role="menuitemradio" aria-checked={view === "single"} onClick={pick(() => onView("single"))}>
              <span className="rd-menu-check">{view === "single" && <Check size={14} aria-hidden="true" />}</span>Single page
            </button>
            <button type="button" role="menuitemradio" aria-checked={view === "two"} onClick={pick(() => onView("two"))}>
              <span className="rd-menu-check">{view === "two" && <Check size={14} aria-hidden="true" />}</span>Two pages
            </button>
          </>}
        </div>
      )}
    </div>
  );
}

function DownloadMenu({ onExport, busy }: { onExport(format: ExportFormat): void; busy: boolean }) {
  const { open, setOpen, ref } = usePopover();
  return (
    <div className="rd-popover-anchor" ref={ref}>
      <button type="button" className="rd-icon" aria-label="Download" title="Download" aria-haspopup="menu" aria-expanded={open} disabled={busy} onClick={() => setOpen(!open)}>
        <Download size={17} aria-hidden="true" />
      </button>
      {open && (
        <div className="rd-menu rd-menu--right rd-menu--wide" role="menu" aria-label="Download">
          {EXPORTS.map((x) => (
            <button
              key={x.format}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onExport(x.format);
              }}
            >
              <span className="rd-menu-two">
                <span>{x.label}</span>
                <span className="rd-menu-hint">{x.hint}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** On narrow screens the tool buttons fold into this one: the current tool, and a list of all of them. */
function ToolPicker({ tool, onTool }: { tool: Tool; onTool(tool: Tool): void }) {
  const { open, setOpen, ref } = usePopover();
  const current = TOOL_BUTTONS.find((b) => b.tool === tool) ?? TOOL_BUTTONS[0]!;
  return (
    <div className="rd-popover-anchor rd-tool-picker" ref={ref}>
      <button type="button" className="rd-color-button" aria-label={`Tool: ${current.label}`} title="Markup tools" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span aria-hidden="true">{current.icon}</span>
      </button>
      {open && (
        <div className="rd-menu" role="menu" aria-label="Markup tools">
          {TOOL_BUTTONS.map((b) => (
            <button
              key={b.tool}
              type="button"
              role="menuitemradio"
              aria-checked={b.tool === tool}
              onClick={() => {
                onTool(b.tool);
                setOpen(false);
              }}
            >
              <span className="rd-menu-check" aria-hidden="true">{b.icon}</span>
              {b.label}
              <span className="rd-menu-key">{b.key}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export interface ToolbarProps {
  library: ReactNode;
  notesFormatHost(node: HTMLDivElement | null): void;
  onBackup?(): void;
  file: FileActions;
  theme: Theme;
  onTheme(theme: Theme): void;
  /** True when the reader is showing dark mode (chosen, or the system's). */
  dark: boolean;
  onTour(): void;
  onNotesFolder?(): void;
  hasPages: boolean;
  home?: boolean;
  documentView?: React.ReactNode;
  researchToggle?: React.ReactNode;
  textView?: boolean;
  thumbsOpen: boolean;
  onThumbs(): void;
  jumpValue: string;
  pageCount: number;
  currentPage: number;
  onJumpValue(value: string): void;
  onJump(): void;
  tool: Tool;
  onTool(tool: Tool): void;
  color: HighlightColor;
  tone: ColorTone;
  onColor(color: HighlightColor, tone: ColorTone): void;
  eraserSize: EraserSize;
  onEraserSize(size: EraserSize): void;
  onClearPage(): void;
  onClearAll(): void;
  view: "single" | "two";
  onView(view: "single" | "two"): void;
  scale: number;
  fit: boolean;
  onZoom(scale: number): void;
  onZoomIn(): void;
  onZoomOut(): void;
  onFit(): void;
  notesOpen: boolean;
  notesTarget: boolean;
  hasNotes: boolean;
  onNotes(): void;
  onExport(format: ExportFormat): void;
  exporting: boolean;
  search: { query: string; onQuery(q: string): void; count: number; index: number; onStep(direction: 1 | -1): void };
  /** The search box, so Ctrl/⌘+F can focus it. */
  searchRef: React.RefObject<HTMLInputElement | null>;
}

/**
 * The top bar, by priority. As the window narrows, sections fold away: the tool buttons become one
 * tool menu, the search box becomes a button, and Download moves into the ⋯ menu.
 * Left to right: the document and pages, the markup tools (the most used), then reading aids
 * (search, notes, download, zoom) and the ⋯ menu.
 */
const isCollapsed = (v: unknown): v is boolean => typeof v === "boolean";

export function Toolbar({ searchRef, notesFormatHost, ...p }: ToolbarProps) {
  const { search } = p;
  // The bar can fold away to a thin strip for more room to read. Remembered in this browser.
  const [collapsed, setCollapsed] = usePref<boolean>("toolbar-collapsed", false, isCollapsed);
  const revealRef = useRef<HTMLButtonElement>(null);
  const hideRef = useRef<HTMLButtonElement>(null);
  // In the desktop app the bar is the window's title bar: it is a drag handle, leaves room for the Mac
  // traffic lights, or (on Windows) carries the window's own buttons.
  const desktop = isDesktop();
  const cls = [
    p.hasPages ? "rd-toolbar" : "rd-toolbar rd-toolbar--start",
    collapsed && "rd-toolbar--collapsed",
    p.home && "rd-toolbar--workspace-home",
    desktop && "rd-toolbar--app",
    isMacApp() && "rd-toolbar--mac",
    isWindowsApp() && "rd-toolbar--win",
  ].filter(Boolean).join(" ");
  // Keep keyboard focus on the button that now exists, when the bar folds or opens.
  const fold = (next: boolean) => {
    setCollapsed(next);
    requestAnimationFrame(() => (next ? revealRef : hideRef).current?.focus());
  };
  return (
    <header className={cls} data-tauri-drag-region={desktop ? "" : undefined}>
      {collapsed ? (
        <button ref={revealRef} type="button" className="rd-toolbar-reveal" aria-label="Show toolbar" aria-expanded={false} title="Show toolbar" onClick={() => fold(false)}>
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      ) : (
        <>
      <div className="rd-toolbar-group rd-toolbar-doc">
        {p.hasPages && !p.textView && (
          <button type="button" className="rd-icon rd-pages-toggle" aria-label={p.thumbsOpen ? "Hide pages" : "Show pages"} aria-pressed={p.thumbsOpen} title="Pages sidebar" onClick={p.onThumbs}>
            <PanelLeft size={17} aria-hidden="true" />
          </button>
        )}
        {p.library}
        {p.hasPages && (
          <form
            className="rd-jump"
            onSubmit={(e) => {
              e.preventDefault();
              p.onJump();
            }}
          >
            <input inputMode="numeric" aria-label="Page" value={p.jumpValue} onChange={(e) => p.onJumpValue(e.target.value)} onFocus={(e) => e.target.select()} />
            <span className="rd-jump-total">of {p.pageCount}</span>
          </form>
        )}
      </div>

      {p.hasPages && (
        <>
          <div className="rd-toolbar-group rd-toolbar-tools">
            {(!p.textView || p.notesTarget) && <>
              <ToolPicker tool={p.tool} onTool={p.onTool} />
              <div
                className="rd-segmented rd-segmented--tools"
                role="group"
                aria-label="Markup tools"
                style={{ "--tool-index": Math.max(0, TOOL_BUTTONS.findIndex((b) => b.tool === p.tool)) } as React.CSSProperties}
              >
                <span className="rd-tool-slider" aria-hidden="true" />
                {TOOL_BUTTONS.map((b) => (
                  <button key={b.tool} type="button" className="rd-icon" aria-label={b.label} title={`${b.label} (${b.key})`} aria-pressed={p.tool === b.tool} onClick={() => p.onTool(b.tool)}>
                    <span aria-hidden="true">{b.icon}</span>
                  </button>
                ))}
              </div>
              {p.tool === "eraser" && !p.notesTarget ? (
                <EraserOptions size={p.eraserSize} onSize={p.onEraserSize} onClearPage={p.onClearPage} onClearAll={p.onClearAll} page={p.currentPage} />
              ) : (
                <ColorPicker color={p.color} tone={p.tone} onColor={p.onColor} dark={p.dark} />
              )}
            </>}
            {p.notesOpen && <div className="rd-toolbar-notes" ref={notesFormatHost} />}
          </div>

          <div className="rd-toolbar-group rd-toolbar-end">
            <button
              type="button"
              className="rd-icon rd-search-toggle rd-badged"
              aria-label={p.notesTarget ? "Find in notes" : "Find in document"}
              title="Search (⌘F)"
              onClick={() => searchRef.current?.focus()}
            >
              <Search size={17} aria-hidden="true" />
              {search.query.trim() !== "" && <span className="rd-badge rd-badge--dot" aria-hidden="true" />}
            </button>
            <form
              className={search.query.trim() ? "rd-search rd-search--active" : "rd-search"}
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                search.onStep(1);
              }}
            >
              <Search size={14} aria-hidden="true" className="rd-search-icon" />
              <input
                ref={searchRef}
                type="search"
                aria-label={p.notesTarget ? "Find in notes" : "Find in document"}
                placeholder={p.notesTarget ? "Search notes" : "Search"}
                value={search.query}
                onChange={(e) => search.onQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") search.onQuery("");
                  if (e.key === "Enter" && e.shiftKey) {
                    e.preventDefault();
                    search.onStep(-1);
                  }
                }}
              />
              {search.query.trim() !== "" && (
                <>
                  <span className="rd-find-count" aria-live="polite">{search.count === 0 ? "No results" : `${search.index + 1} / ${search.count}`}</span>
                  <button type="button" className="rd-icon rd-icon--small" aria-label="Previous match" disabled={search.count === 0} onMouseDown={(e) => e.preventDefault()} onClick={() => search.onStep(-1)}>
                    <ChevronUp size={14} aria-hidden="true" />
                  </button>
                  <button type="button" className="rd-icon rd-icon--small" aria-label="Next match" disabled={search.count === 0} onMouseDown={(e) => e.preventDefault()} onClick={() => search.onStep(1)}>
                    <ChevronDown size={14} aria-hidden="true" />
                  </button>
                  <button type="button" className="rd-icon rd-icon--small rd-search-clear" aria-label="Clear search" title="Clear (Esc)" onMouseDown={(e) => e.preventDefault()} onClick={() => search.onQuery("")}>
                    <X size={13} aria-hidden="true" />
                  </button>
                </>
              )}
            </form>
            {p.documentView}
            {p.researchToggle}
            <button type="button" className="rd-icon rd-badged" aria-label="Notes" title="Notes" aria-pressed={p.notesOpen} onClick={p.onNotes}>
              <StickyNote size={17} aria-hidden="true" />
            </button>
            <div className="rd-wide-only">
              <DownloadMenu onExport={p.onExport} busy={p.exporting} />
            </div>
            {!p.textView && <div className="rd-segmented rd-layout-toggle" role="group" aria-label="Page layout">
              <button type="button" className="rd-icon" aria-label="Single page" title="Single page" aria-pressed={p.view === "single"} onClick={() => p.onView("single")}>
                <RectangleVertical size={16} aria-hidden="true" />
              </button>
              <button type="button" className="rd-icon" aria-label="Two pages" title="Two pages side by side" aria-pressed={p.view === "two"} onClick={() => p.onView("two")}>
                <Columns2 size={16} aria-hidden="true" />
              </button>
            </div>}
            <div className="rd-segmented rd-zoom" role="group" aria-label="Zoom">
              <button type="button" className="rd-icon rd-zoom-step" aria-label="Zoom out" title="Zoom out (⌘−)" disabled={p.scale <= MIN_SCALE} onClick={p.onZoomOut}>
                <ZoomOut size={16} aria-hidden="true" />
              </button>
              <ZoomMenu scale={p.scale} fit={p.fit} view={p.view} textView={p.textView} onZoom={p.onZoom} onFit={p.onFit} onView={p.onView} />
              <button type="button" className="rd-icon rd-zoom-step" aria-label="Zoom in" title="Zoom in (⌘+)" disabled={p.scale >= MAX_SCALE} onClick={p.onZoomIn}>
                <ZoomIn size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        </>
      )}
      <div className="rd-toolbar-more">
        <MoreMenu
          file={p.file}
          onBackup={p.onBackup}
          phone={p.hasPages ? { textView: p.textView, view: p.view, onView: p.onView, onZoomIn: p.onZoomIn, onZoomOut: p.onZoomOut, onFit: p.onFit, onFind: () => searchRef.current?.focus() } : undefined}
          theme={p.theme} onTheme={p.onTheme} onTour={p.onTour} onNotesFolder={p.onNotesFolder} onExport={p.hasPages ? p.onExport : undefined} />
      </div>
        <button ref={hideRef} type="button" className="rd-icon rd-toolbar-hide" aria-label="Hide toolbar" aria-expanded={true} title="Hide toolbar" onClick={() => fold(true)}>
          <ChevronUp size={16} aria-hidden="true" />
        </button>
        </>
      )}
      {isWindowsApp() && (
        <div className="rd-caption">
          <button type="button" aria-label="Minimize" title="Minimize" onClick={() => void windowAction("minimize")}>
            <Minus size={14} aria-hidden="true" />
          </button>
          <button type="button" aria-label="Maximize or restore" title="Maximize or restore" onClick={() => void windowAction("toggleMaximize")}>
            <Square size={11} aria-hidden="true" />
          </button>
          <button type="button" className="rd-caption-close" aria-label="Close" title="Close" onClick={() => void windowAction("close")}>
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}
    </header>
  );
}

const formatBytes = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
const formatDate = (d?: Date) => (d ? d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : undefined);

/** The usual name of a page size given in PDF points, if it is a common one. */
export function paperName(width: number, height: number): string | undefined {
  const [w, h] = [Math.min(width, height), Math.max(width, height)];
  const near = (a: number, b: number) => Math.abs(a - b) < 3;
  if (near(w, 612) && near(h, 792)) return "US Letter";
  if (near(w, 595) && near(h, 842)) return "A4";
  if (near(w, 612) && near(h, 1008)) return "US Legal";
  if (near(w, 420) && near(h, 595)) return "A5";
  return undefined;
}

export interface InfoPanelProps {
  name: string;
  pageCount: number;
  pageWidth: number;
  pageHeight: number;
  info: DocumentInfo;
  activePage?: PdfPage;
  noteCount: number;
  markCount: number;
  onClose(): void;
}

/** Document info (like Preview's Inspector): what the PDF says about itself, and its size. */
export function InfoPanel({ name, pageCount, pageWidth, pageHeight, info, activePage, noteCount, markCount, onClose }: InfoPanelProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const outside = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && onClose();
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      onClose();
    };
    const timer = setTimeout(() => document.addEventListener("mousedown", outside));
    document.addEventListener("keydown", escape);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [onClose]);
  const source = webAddress(info.sourceUrl);
  const inches = `${(pageWidth / 72).toFixed(2)} × ${(pageHeight / 72).toFixed(2)} in`;
  const mm = `${Math.round((pageWidth / 72) * 25.4)} × ${Math.round((pageHeight / 72) * 25.4)} mm`;
  const paper = paperName(pageWidth, pageHeight);
  const kinds: Record<DocumentInfo["sourceType"], string> = {
    pdf: "PDF", image: "Image (made into a PDF page)", text: "Text file", markdown: "Markdown file", html: "HTML file", docx: "Word document", web: "Web page",
  };
  const groups: { title: string; rows: [string, string | undefined][] }[] = [
    { title: "Document", rows: [["Title", info.title], ["Author", info.author], ["Subject", info.subject], ["Keywords", info.keywords]] },
    {
      title: "File",
      rows: [
        ["Opened from", info.sourceUrl ? `${kinds[info.sourceType]} · ${info.sourceUrl}` : kinds[info.sourceType]],
        ["Pages", String(pageCount)],
        ["Page size", `${paper ? `${paper} · ` : ""}${inches} (${mm})`],
        ["File size", formatBytes(info.fileSize)],
        ["PDF version", info.pdfVersion],
        ["Made with", info.creator],
        ["PDF producer", info.producer],
      ],
    },
    { title: "Dates", rows: [["Created", formatDate(info.created)], ["Modified", formatDate(info.modified)], ["Added here", formatDate(new Date(info.addedAt))]] },
    { title: "Your work", rows: [["Notes", noteCount ? "Written" : "None yet"], ["Marks", String(markCount)]] },
  ];
  return (
    <div ref={ref} className="rd-popover rd-info rd-info--floating" role="dialog" aria-label="Document info">
      <header className="rd-info-head">
        <span className="rd-info-icon" aria-hidden="true">
          <FileText size={18} />
        </span>
        <div className="rd-info-titles">
          <h3>Document info</h3>
          <p title={name}>{name}</p>
        </div>
        <button type="button" className="rd-icon rd-info-close" aria-label="Close document info" onClick={onClose}>
          <X size={15} aria-hidden="true" />
        </button>
      </header>
      {source && !isDesktop() && (
        <a className="rd-open" href={source} target="_blank" rel="noopener noreferrer">Open original source</a>
      )}
      {activePage && !isDesktop() && <PageLinks key={activePage.number} page={activePage} source={source} />}
      {groups.map((g) => {
        const rows = g.rows.filter(([, value]) => value !== undefined && value !== "");
        if (rows.length === 0) return null;
        return (
          <section key={g.title} className="rd-info-group">
            <h4>{g.title}</h4>
            <dl>
              {rows.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        );
      })}
    </div>
  );
}

function PageLinks({ page, source }: { page: PdfPage; source?: string }) {
  const [links, setLinks] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    void page.getExternalLinks().then((urls) => {
      if (active) setLinks(urls.flatMap((url) => {
        const safe = webAddress(url);
        return safe && safe !== source ? [safe] : [];
      }));
    }).catch(() => {});
    return () => { active = false; };
  }, [page, source]);
  if (!links.length) return null;
  return (
    <section className="rd-info-group">
      <h4>Links on page {page.number}</h4>
      <ul className="rd-source-links">
        {links.map((link) => (
          <li key={link}><a href={link} target="_blank" rel="noopener noreferrer">{link}</a></li>
        ))}
      </ul>
    </section>
  );
}

export { ALL_COLORS };
