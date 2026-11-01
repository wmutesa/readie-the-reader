import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Download, GripHorizontal, PanelRight, PictureInPicture2, Plus, Trash2, X } from "lucide-react";
import type { NoteRecord } from "@prime/storage";
import { locationLabel } from "./format";
import { NoteEditor } from "./NoteEditor";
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

/**
 * The "Write a note…" box at the top of the panel. Typing creates a note on the current page and keeps
 * saving it; leaving the box (or ⌘/Ctrl+Enter) files it in the list and clears the box for the next one.
 */
function Composer({ page, onCreate, onEdit, onComposing }: { page: number; onCreate(text: string): Promise<string | null>; onEdit(id: string, text: string): void; onComposing(id: string | null): void }) {
  const [round, setRound] = useState(0);
  const draft = useRef<{ id: string | null; creating: Promise<string | null> | null }>({ id: null, creating: null });

  async function save(text: string) {
    const d = draft.current;
    if (d.creating) await d.creating;
    if (d.id) return onEdit(d.id, text);
    if (text.trim() === "") return;
    d.creating = onCreate(text);
    d.id = await d.creating;
    d.creating = null;
    onComposing(d.id);
  }

  function finish() {
    draft.current = { id: null, creating: null };
    onComposing(null);
    setRound((r) => r + 1);
  }

  return (
    <div
      className="rd-composer"
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && e.target instanceof HTMLElement) e.target.blur();
      }}
    >
      <NoteEditor key={round} value="" label={`New note on page ${page}`} placeholder={`Write a note on page ${page}…`} rows={2} onSave={(text) => void save(text)} onBlur={finish} />
    </div>
  );
}

const byPlace = (a: NoteRecord, b: NoteRecord) => a.page - b.page || a.start - b.start || a.createdAt - b.createdAt;

function NoteItem({ note, onShow, onEdit, onRemove, autoFocus }: { note: NoteRecord; onShow(): void; onEdit(text: string): void; onRemove(): void; autoFocus?: boolean }) {
  return (
    <li className="rd-note">
      <div className="rd-note-head">
        <button type="button" className="rd-note-place" onClick={onShow} aria-label={`Show ${locationLabel(note.page, note.line)} on the page`}>
          {locationLabel(note.page, note.line)}
        </button>
        <button type="button" className="rd-icon rd-icon--small rd-note-delete" aria-label="Delete note" title="Delete note" onClick={onRemove}>
          <Trash2 size={13} aria-hidden="true" />
        </button>
      </div>
      {note.quote && <p className="rd-note-quote">“{note.quote}”</p>}
      <NoteEditor
        value={note.text}
        label={`Note at ${locationLabel(note.page, note.line)}`}
        placeholder="Type your note…"
        autoFocus={autoFocus}
        onSave={onEdit}
        onBlur={(text) => {
          // An empty note about the whole page means nothing; one on marked text still points at it.
          if (text.trim() === "" && !note.quote) onRemove();
        }}
      />
    </li>
  );
}

export interface NotesPanelProps {
  layout: NotesLayout;
  onLayout(layout: NotesLayout): void;
  notes: NoteRecord[];
  currentPage: number;
  /** A note just created elsewhere whose box should take the focus. */
  focusNoteId?: string | null;
  onShow(page: number, start: number): void;
  /** Creates a note about the current page and returns it. */
  onAddPageNote(text: string): Promise<NoteRecord | null>;
  onEditNote(id: string, text: string): void;
  onRemoveNote(id: string): void;
  onDownload(): void;
  onClose(): void;
}

/** The notes: docked at the side, or floating over the page (drag it by its header, resize it from the corner). */
export function NotesPanel(props: NotesPanelProps) {
  const { layout, onLayout, notes, currentPage, focusNoteId, onShow, onEditNote, onRemoveNote, onDownload, onClose } = props;
  const [frame, setFrame] = useState<Frame>(() => clampFrame(readPref(FRAME_KEY, defaultFrame(), isFrame)));
  const [composingId, setComposingId] = useState<string | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const floating = layout === "floating";
  // The note being typed in the box at the top is shown there, not twice.
  const sorted = notes.filter((n) => n.id !== composingId).sort(byPlace);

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
    const onResize = () => setFrame((f) => clampFrame(f));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  function onPointerDown(e: PointerEvent<HTMLElement>) {
    if (!floating || (e.target as Element).closest("button:not(.rd-panel-grip)")) return;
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

  function focusComposer() {
    panelRef.current?.querySelector<HTMLTextAreaElement>(".rd-composer textarea")?.focus();
  }

  const tools: ReactNode = (
    <div className="rd-panel-tools">
      <button type="button" className="rd-icon" aria-label="Write a note on this page" title={`New note on page ${currentPage}`} onClick={focusComposer}>
        <Plus size={16} aria-hidden="true" />
      </button>
      <button type="button" className="rd-icon" aria-label="Download notes as Markdown" title="Download notes as Markdown" onClick={onDownload}>
        <Download size={16} aria-hidden="true" />
      </button>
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

  return (
    <section
      ref={panelRef}
      className={floating ? "rd-panel rd-panel--floating" : "rd-panel rd-panel--docked"}
      aria-label="Notes"
      style={floating ? { left: frame.x, top: frame.y, width: frame.width, height: frame.height } : undefined}
    >
      <header className="rd-panel-head" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
        {floating && (
          <button type="button" className="rd-panel-grip rd-icon" aria-label="Move notes panel (arrow keys)" title="Drag to move" onKeyDown={onGripKey}>
            <GripHorizontal size={16} aria-hidden="true" />
          </button>
        )}
        <h2>
          Notes <span className="rd-count">{notes.length}</span>
        </h2>
        {tools}
      </header>

      <div className="rd-panel-body">
        <Composer
          page={currentPage}
          onCreate={async (text) => (await props.onAddPageNote(text))?.id ?? null}
          onEdit={onEditNote}
          onComposing={setComposingId}
        />
        <ul className="rd-notes">
          {sorted.map((n) => (
            <NoteItem
              key={n.id}
              note={n}
              autoFocus={n.id === focusNoteId}
              onShow={() => onShow(n.page, n.start)}
              onEdit={(text) => onEditNote(n.id, text)}
              onRemove={() => onRemoveNote(n.id)}
            />
          ))}
        </ul>
        {sorted.length === 0 && (
          <p className="rd-panel-empty">Type above to write a note on this page, or select text in the PDF and choose Note. Notes save as you type.</p>
        )}
      </div>
    </section>
  );
}
