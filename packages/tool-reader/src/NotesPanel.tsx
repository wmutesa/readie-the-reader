import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, type Ref } from "react";
import { CircleHelp, Download, FileText, GripHorizontal, PanelRight, PictureInPicture2, Ellipsis, X } from "lucide-react";
import type { CompanionView } from "./ReaderCompanion";
import { NotesGuide } from "./NotesGuide";
import { NotesEditor, type NotesEditorHandle, type QuoteRequest } from "./NotesEditor";
import { NOTES_TEMPLATE_HTML, notesPlainText, notesToHtml } from "./notesDoc";
import { readPref, writePref } from "./prefs";

export type NotesLayout = "docked" | "floating";

/** Where the floating panel is and how big, remembered in this browser between visits. */
interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
}

const FRAME_KEY = "notes-panel";
const WIDTH_KEY = "notes-width";
/** The docked panel stays between a comfortable minimum and most of the window. */
function clampWidth(w: number) {
  const max = typeof window === "undefined" ? 760 : Math.max(280, Math.min(760, window.innerWidth * 0.6));
  return Math.round(Math.min(max, Math.max(260, w)));
}
const MIN_WIDTH = 260;
const MIN_HEIGHT = 220;

function defaultFrame(): Frame {
  const width = 340;
  return { x: Math.max(16, window.innerWidth - width - 24), y: 96, width, height: Math.min(520, window.innerHeight - 130) };
}

/** Keeps at least the header on screen, so the panel can always be grabbed again. */
function clampFrame(f: Frame): Frame {
  const width = Math.max(MIN_WIDTH, Math.min(f.width, window.innerWidth - 16));
  const height = Math.max(MIN_HEIGHT, Math.min(f.height, window.innerHeight - 16));
  return {
    width,
    height,
    x: Math.min(Math.max(f.x, 8 - width + 120), window.innerWidth - 120),
    y: Math.min(Math.max(f.y, 8), window.innerHeight - 48),
  };
}

const isFrame = (v: unknown): v is Frame =>
  typeof v === "object" && v !== null && ["x", "y", "width", "height"].every((k) => Number.isFinite((v as Record<string, unknown>)[k]));

export interface NotesPanelProps {
  showFooter?: boolean;
  designWidth?: boolean;
  compactTools?: boolean;
  companion?: { view: CompanionView; onView(view: CompanionView): void; contents?: ReactNode };
  zoom: number;
  formatHost: HTMLElement | null;
  editorRef: Ref<NotesEditorHandle>;
  onEditorFocus(): void;
  layout: NotesLayout;
  onLayout(layout: NotesLayout): void;
  text: string;
  ready: boolean;
  saving: boolean;
  onText(text: string): void;
  /** Passages to quote into the notes where the reader was writing (from "Note" in the reader). */
  quoteRequest: QuoteRequest | null;
  onDownload(): void;
  onClose(): void;
}

const NOTE_TEMPLATES = [
  ["Paper review", NOTES_TEMPLATE_HTML],
  ["Argument map", "<h3>Central claim</h3><p><br></p><h3>Supporting evidence</h3><p><br></p><h3>Counterarguments</h3><p><br></p><h3>What would change my mind?</h3><p><br></p>"],
  ["Compare sources", "<h3>Shared question</h3><p><br></p><h3>Where the sources agree</h3><p><br></p><h3>Where they differ</h3><p><br></p><h3>Next source to check</h3><p><br></p>"],
] as const;

const words = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0);

/** The notes: docked at the side, or floating over the page (drag it by its header, resize it from the corner). */
export function NotesPanel(props: NotesPanelProps) {
  const { companion, layout, onLayout, text, ready, saving, onText, quoteRequest, onDownload, onClose } = props;
  const showingNotes = !companion || companion.view === "Notes";
  const [frame, setFrame] = useState<Frame>(() => clampFrame(readPref(FRAME_KEY, defaultFrame(), isFrame)));
  // The guide shows by itself the first time (nothing written yet, never dismissed), and from the ? button.
  const [guide, setGuide] = useState(() => !readPref("notes-guide-seen", false, (v): v is boolean => typeof v === "boolean"));
  const closeGuide = () => {
    setGuide(false);
    writePref("notes-guide-seen", true);
    requestAnimationFrame(() => panelRef.current?.querySelector<HTMLElement>(".rd-notes-page")?.focus());
  };
  const insertTemplate = (template: string = NOTES_TEMPLATE_HTML) => {
    const current = notesToHtml(text);
    onText(current.trim() === "" ? template : `${current}<hr>${template}`);
    closeGuide();
  };
  const panelRef = useRef<HTMLElement>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const floating = layout === "floating";
  // Docked width: drag the left edge (or use the arrow keys on it) to make the notes wider or narrower.
  const fallbackWidth = props.designWidth ? clampWidth(window.innerWidth * (408 / 1848)) : 340;
  const [width, setWidth] = useState(() => clampWidth(readPref(WIDTH_KEY, fallbackWidth, (v): v is number => typeof v === "number")));
  const resize = useRef<{ x: number; width: number } | null>(null);
  const setWidthSaved = (w: number) => {
    const next = clampWidth(w);
    setWidth(next);
    writePref(WIDTH_KEY, next);
  };

  // Remember the size when the reader resizes the floating panel from its corner.
  useEffect(() => {
    const el = panelRef.current;
    if (!el || !floating || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      setFrame((f) => {
        const next = { ...f, width: el.offsetWidth, height: el.offsetHeight };
        if (next.width === f.width && next.height === f.height) return f;
        writePref(FRAME_KEY, next);
        return next;
      });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [floating]);

  useEffect(() => {
    const onResize = () => {
      setFrame((f) => clampFrame(f));
      setWidth((w) => clampWidth(w));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  function onPointerDown(e: PointerEvent<HTMLElement>) {
    if (!floating || (e.target as Element).closest("button:not(.rd-panel-grip), summary")) return;
    drag.current = { dx: e.clientX - frame.x, dy: e.clientY - frame.y };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  }
  function onPointerMove(e: PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (d) setFrame((f) => clampFrame({ ...f, x: e.clientX - d.dx, y: e.clientY - d.dy }));
  }
  function onPointerUp() {
    if (!drag.current) return;
    drag.current = null;
    setFrame((f) => {
      writePref(FRAME_KEY, f);
      return f;
    });
  }
  function onGripKey(e: KeyboardEvent<HTMLButtonElement>) {
    const step = e.shiftKey ? 60 : 20;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    setFrame((f) => {
      const next = clampFrame({ ...f, x: f.x + move[0], y: f.y + move[1] });
      writePref(FRAME_KEY, next);
      return next;
    });
  }

  const tools: ReactNode = (
    <div className="rd-panel-tools">
      {showingNotes && <>
        <button type="button" className="rd-icon" aria-label="How to take good notes" title="How to take good notes" aria-pressed={guide} onClick={() => (guide ? closeGuide() : setGuide(true))}>
          <CircleHelp size={16} aria-hidden="true" />
        </button>
        <details className="rd-notes-templates">
          <summary className="rd-icon" aria-label="Reading templates" title="Reading templates"><FileText size={16} aria-hidden="true" /></summary>
          <div>
            {NOTE_TEMPLATES.map(([label, template]) => <button key={label} type="button" disabled={!ready} onClick={(event) => {
              event.currentTarget.closest("details")?.removeAttribute("open");
              insertTemplate(template);
            }}>{label}</button>)}
          </div>
        </details>
        <button type="button" className="rd-icon" aria-label="Download notes as PDF" title="Download notes as PDF" onClick={onDownload}>
          <Download size={16} aria-hidden="true" />
        </button>
      </>}
      {floating ? (
        <button type="button" className="rd-icon" aria-label="Dock notes to the side" title="Dock to the side" onClick={() => onLayout("docked")}>
          <PanelRight size={16} aria-hidden="true" />
        </button>
      ) : (
        <button type="button" className="rd-icon" aria-label="Pop out notes" title="Pop out (float over the page)" onClick={() => onLayout("floating")}>
          <PictureInPicture2 size={16} aria-hidden="true" />
        </button>
      )}
      <button type="button" className="rd-icon" aria-label="Close notes" title="Close notes" onClick={onClose}>
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );

  const panelStyle: CSSProperties & { "--notes-w": string; "--notes-zoom": number } = {
    "--notes-w": `${width}px`,
    "--notes-zoom": props.zoom,
    ...(floating ? { left: frame.x, top: frame.y, width: frame.width, height: frame.height } : {}),
  };

  return (
    <section
      ref={panelRef}
      className={floating ? "rd-panel rd-panel--floating" : "rd-panel rd-panel--docked"}
      aria-label="Notes"
      style={panelStyle}
    >
      {!floating && (
        <div
          className="rd-notes-resizer"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize notes"
          aria-valuenow={width}
          aria-valuemin={260}
          aria-valuemax={760}
          tabIndex={0}
          title="Drag to resize"
          onPointerDown={(e) => {
            resize.current = { x: e.clientX, width };
            e.currentTarget.setPointerCapture(e.pointerId);
            e.preventDefault();
          }}
          onPointerMove={(e) => {
            const r = resize.current;
            if (r) setWidth(clampWidth(r.width + (r.x - e.clientX)));
          }}
          onPointerUp={() => {
            if (!resize.current) return;
            resize.current = null;
            writePref(WIDTH_KEY, width);
          }}
          onPointerCancel={() => (resize.current = null)}
          onDoubleClick={() => setWidthSaved(fallbackWidth)}
          onKeyDown={(e) => {
            const step = e.shiftKey ? 60 : 20;
            if (e.key === "ArrowLeft") setWidthSaved(width + step);
            else if (e.key === "ArrowRight") setWidthSaved(width - step);
            else return;
            e.preventDefault();
          }}
        />
      )}
      {!props.compactTools && <header className="rd-panel-head" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
        {floating && (
          <button type="button" className="rd-panel-grip rd-icon" aria-label="Move notes panel (arrow keys)" title="Drag to move" onKeyDown={onGripKey}>
            <GripHorizontal size={16} aria-hidden="true" />
          </button>
        )}
        <h2>{companion ? "Notebook" : "Notes"}</h2>
        <span className="rd-notes-status" aria-live="polite">{saving ? "Saving…" : text.trim() ? "Saved" : ""}</span>
        {tools}
      </header>}

      {companion && (
        <div className="rd-companion-tabs" role="group" aria-label="Notebook views">
          {(["Notes", "Annotations", "Research"] as const).map((view) => (
            <button key={view} type="button" aria-label={view === "Notes" ? "Notebook notes" : undefined} aria-pressed={companion.view === view} onClick={() => companion.onView(view)}>{view}</button>
          ))}
          {props.compactTools && <details className="rd-companion-more">
            <summary aria-label="Notebook actions" title="Notebook actions" className="rd-icon"><Ellipsis size={17} aria-hidden="true" /></summary>
            {tools}
          </details>}
        </div>
      )}
      {companion && <div className="rd-companion-count">{showingNotes ? (notesPlainText(text).trim() ? "1 note" : "No notes yet") : companion.view}</div>}
      {!showingNotes && <div className="rd-panel-body">{companion?.contents}</div>}
      <div className="rd-panel-body rd-notes-doc" hidden={!showingNotes}>
        {showingNotes && guide && <NotesGuide empty={text.trim() === ""} onUseFormat={() => insertTemplate()} onClose={closeGuide} />}
        <div hidden={guide} className="rd-notes-body">
          <NotesEditor formatHost={guide || !showingNotes ? null : props.formatHost} editorRef={props.editorRef} onFocus={props.onEditorFocus} value={text} ready={ready} onChange={onText} quoteRequest={quoteRequest} />
        </div>
        {props.showFooter !== false && <p className="rd-notes-foot">{words(notesPlainText(text))} {words(notesPlainText(text)) === 1 ? "word" : "words"} · saves as you type</p>}
      </div>
    </section>
  );
}
