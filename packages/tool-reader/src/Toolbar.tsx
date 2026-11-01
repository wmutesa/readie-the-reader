import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeftRight, Brush, ChevronDown, ChevronUp, Columns2, Eraser, Highlighter, Info, MousePointer2, NotebookPen,
  PanelLeft, PenLine, RectangleVertical, Search, StickyNote, Strikethrough, Underline, ZoomIn, ZoomOut,
} from "lucide-react";
import type { HighlightColor } from "@prime/storage";
import { HIGHLIGHT_COLORS, HIGHLIGHT_COLOR_NAMES, INK_COLORS } from "./colors";
import type { Tool } from "./tools";
import { MAX_SCALE, MIN_SCALE } from "./zoom";

const TOOL_BUTTONS: { tool: Tool; label: string; icon: ReactNode; key: string }[] = [
  { tool: "select", label: "Select text", icon: <MousePointer2 size={16} />, key: "V" },
  { tool: "highlight", label: "Highlight", icon: <Highlighter size={16} />, key: "H" },
  { tool: "underline", label: "Underline", icon: <Underline size={16} />, key: "U" },
  { tool: "strike", label: "Strike through", icon: <Strikethrough size={16} />, key: "S" },
  { tool: "pen", label: "Pen", icon: <PenLine size={16} />, key: "P" },
  { tool: "marker", label: "Marker", icon: <Brush size={16} />, key: "M" },
  { tool: "eraser", label: "Eraser", icon: <Eraser size={16} />, key: "E" },
];

export const TOOL_KEYS: Record<string, Tool> = Object.fromEntries(TOOL_BUTTONS.map((b) => [b.key.toLowerCase(), b.tool]));

/** A small popover that closes on Escape or a click outside it. */
function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return { open, setOpen, ref };
}

function ColorPicker({ color, onColor }: { color: HighlightColor; onColor(color: HighlightColor): void }) {
  const { open, setOpen, ref } = usePopover();
  return (
    <div className="rd-popover-anchor" ref={ref}>
      <button type="button" className="rd-color-button" aria-label={`Color: ${color}`} title="Color" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="rd-color-dot" style={{ background: HIGHLIGHT_COLORS[color], boxShadow: `inset 0 0 0 2px ${INK_COLORS[color]}` }} />
        <ChevronDown size={12} aria-hidden="true" />
      </button>
      {open && (
        <div className="rd-popover rd-color-grid" role="radiogroup" aria-label="Markup color">
          {HIGHLIGHT_COLOR_NAMES.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={c === color}
              aria-label={c}
              title={c}
              className="rd-swatch"
              style={{ background: HIGHLIGHT_COLORS[c], boxShadow: `inset 0 0 0 1.5px ${INK_COLORS[c]}` }}
              onClick={() => {
                onColor(c);
                setOpen(false);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export interface ToolbarProps {
  library: ReactNode;
  hasPages: boolean;
  thumbsOpen: boolean;
  onThumbs(): void;
  jumpValue: string;
  pageCount: number;
  onJumpValue(value: string): void;
  onJump(): void;
  tool: Tool;
  onTool(tool: Tool): void;
  color: HighlightColor;
  onColor(color: HighlightColor): void;
  view: "single" | "two";
  onView(view: "single" | "two"): void;
  scale: number;
  fit: boolean;
  onZoomIn(): void;
  onZoomOut(): void;
  onFit(): void;
  notesOpen: boolean;
  noteCount: number;
  onNotes(): void;
  onSummary(): void;
  info: ReactNode;
  search: { query: string; onQuery(q: string): void; count: number; index: number; onStep(direction: 1 | -1): void };
  /** The search box, so Ctrl/⌘+F can focus it. */
  searchRef: React.RefObject<HTMLInputElement | null>;
}

/** The top bar, in Preview's order: document · markup tools · view · notes and search. */
export function Toolbar({ searchRef, ...p }: ToolbarProps) {
  const { search } = p;
  return (
    <header className="rd-toolbar">
      <div className="rd-toolbar-group rd-toolbar-doc">
        {p.hasPages && (
          <button type="button" className="rd-icon" aria-label={p.thumbsOpen ? "Hide pages" : "Show pages"} aria-pressed={p.thumbsOpen} title="Pages sidebar" onClick={p.onThumbs}>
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
            <div className="rd-segmented" role="group" aria-label="Markup tools">
              {TOOL_BUTTONS.map((b) => (
                <button
                  key={b.tool}
                  type="button"
                  className="rd-icon"
                  aria-label={b.label}
                  title={`${b.label} (${b.key})`}
                  aria-pressed={p.tool === b.tool}
                  onClick={() => p.onTool(b.tool)}
                >
                  <span aria-hidden="true">{b.icon}</span>
                </button>
              ))}
            </div>
            <ColorPicker color={p.color} onColor={p.onColor} />
          </div>

          <div className="rd-toolbar-group rd-toolbar-end">
            <div className="rd-segmented" role="group" aria-label="Page layout">
              <button type="button" className="rd-icon" aria-label="Single page" title="Single page" aria-pressed={p.view === "single"} onClick={() => p.onView("single")}>
                <RectangleVertical size={16} aria-hidden="true" />
              </button>
              <button type="button" className="rd-icon" aria-label="Two pages" title="Two pages side by side" aria-pressed={p.view === "two"} onClick={() => p.onView("two")}>
                <Columns2 size={16} aria-hidden="true" />
              </button>
            </div>
            <div className="rd-segmented" role="group" aria-label="Zoom">
              <button type="button" className="rd-icon" aria-label="Zoom out" title="Zoom out (⌘−)" disabled={p.scale <= MIN_SCALE} onClick={p.onZoomOut}>
                <ZoomOut size={16} aria-hidden="true" />
              </button>
              <span className="rd-zoom-value" aria-live="polite">{Math.round(p.scale * 100)}%</span>
              <button type="button" className="rd-icon" aria-label="Zoom in" title="Zoom in (⌘+)" disabled={p.scale >= MAX_SCALE} onClick={p.onZoomIn}>
                <ZoomIn size={16} aria-hidden="true" />
              </button>
              <button type="button" className="rd-icon" aria-label="Fit width" title="Fit width (⌘0)" aria-pressed={p.fit} onClick={p.onFit}>
                <ArrowLeftRight size={16} aria-hidden="true" />
              </button>
            </div>
            <span className="rd-toolbar-sep" aria-hidden="true" />
            {p.info}
            <button type="button" className="rd-icon" aria-label="Add summary" title="Summary" onClick={p.onSummary}>
              <NotebookPen size={17} aria-hidden="true" />
            </button>
            <button type="button" className="rd-icon rd-badged" aria-label="Notes" title="Notes" aria-pressed={p.notesOpen} onClick={p.onNotes}>
              <StickyNote size={17} aria-hidden="true" />
              {p.noteCount > 0 && <span className="rd-badge" aria-hidden="true">{p.noteCount}</span>}
            </button>
            <form
              className="rd-search"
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
                aria-label="Find in document"
                placeholder="Search"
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
                  <button type="button" className="rd-icon rd-icon--small" aria-label="Previous match" disabled={search.count === 0} onClick={() => search.onStep(-1)}>
                    <ChevronUp size={14} aria-hidden="true" />
                  </button>
                  <button type="button" className="rd-icon rd-icon--small" aria-label="Next match" disabled={search.count === 0} onClick={() => search.onStep(1)}>
                    <ChevronDown size={14} aria-hidden="true" />
                  </button>
                </>
              )}
            </form>
          </div>
        </>
      )}
    </header>
  );
}

export interface InfoButtonProps {
  name: string;
  pageCount: number;
  pageWidth: number;
  pageHeight: number;
  info: import("./useDocument").DocumentInfo;
  noteCount: number;
  markCount: number;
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

/** Info (like Preview's Inspector): what the PDF says about itself, and its size. */
export function InfoButton({ name, pageCount, pageWidth, pageHeight, info, noteCount, markCount }: InfoButtonProps) {
  const { open, setOpen, ref } = usePopover();
  const inches = `${(pageWidth / 72).toFixed(2)} × ${(pageHeight / 72).toFixed(2)} in`;
  const mm = `${Math.round((pageWidth / 72) * 25.4)} × ${Math.round((pageHeight / 72) * 25.4)} mm`;
  const paper = paperName(pageWidth, pageHeight);
  const rows: [string, string | undefined][] = [
    ["File", name],
    ["Title", info.title],
    ["Author", info.author],
    ["Subject", info.subject],
    ["Keywords", info.keywords],
    ["Pages", String(pageCount)],
    ["Page size", `${paper ? `${paper} · ` : ""}${inches} (${mm})`],
    ["File size", formatBytes(info.fileSize)],
    ["Created", formatDate(info.created)],
    ["Modified", formatDate(info.modified)],
    ["Made with", info.creator],
    ["PDF producer", info.producer],
    ["PDF version", info.pdfVersion],
    ["Added here", formatDate(new Date(info.addedAt))],
    ["Your notes", String(noteCount)],
    ["Your marks", String(markCount)],
  ];
  return (
    <div className="rd-popover-anchor" ref={ref}>
      <button type="button" className="rd-icon" aria-label="Document info" title="Document info" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Info size={17} aria-hidden="true" />
      </button>
      {open && (
        <div className="rd-popover rd-info" role="dialog" aria-label="Document info">
          <h3>Document info</h3>
          <dl>
            {rows
              .filter(([, value]) => value !== undefined && value !== "")
              .map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
          </dl>
        </div>
      )}
    </div>
  );
}
