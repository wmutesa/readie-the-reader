import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Download, GripHorizontal, Plus, X } from "lucide-react";
import type { NoteRecord } from "@prime/storage";
import { locationLabel } from "./format";

/** Where the panel is and how big, remembered in this browser between visits. */
interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
}

const STORAGE_KEY = "prime-reader:notes-panel";
const MIN_WIDTH = 260;
const MIN_HEIGHT = 220;

function defaultFrame(): Frame {
  const width = 340;
  return { x: Math.max(16, window.innerWidth - width - 24), y: 72, width, height: Math.min(520, window.innerHeight - 110) };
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

function loadFrame(): Frame {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Frame | null;
    if (saved && [saved.x, saved.y, saved.width, saved.height].every(Number.isFinite)) return clampFrame(saved);
  } catch {
    // Storage can be unavailable (private window); the default position is fine.
  }
  return defaultFrame();
}

function saveFrame(frame: Frame) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(frame));
  } catch {
    // Not saved this time; nothing else depends on it.
  }
}

const byPlace = (a: NoteRecord, b: NoteRecord) => a.page - b.page || a.start - b.start || a.createdAt - b.createdAt;

function NoteItem({ note, onShow, onEdit, onRemove }: { note: NoteRecord; onShow(): void; onEdit(text: string): void; onRemove(): void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note.text);
  return (
    <li className="rd-note">
      <button type="button" className="rd-note-place" onClick={onShow} aria-label={`Show ${locationLabel(note.page, note.line)} on the page`}>
        {locationLabel(note.page, note.line)}
      </button>
      {note.quote && <p className="rd-note-quote">“{note.quote}”</p>}
      {editing ? (
        <>
          <textarea aria-label="Edit note" rows={3} value={draft} autoFocus onChange={(e) => setDraft(e.target.value)} />
          <div className="rd-note-actions">
            <button
              type="button"
              disabled={draft.trim() === ""}
              onClick={() => {
                onEdit(draft.trim());
                setEditing(false);
              }}
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => {
                setDraft(note.text);
                setEditing(false);
              }}
            >
              Cancel
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="rd-note-text">{note.text}</p>
          <div className="rd-note-actions">
            <button type="button" onClick={onShow}>Show on page</button>
            <button type="button" onClick={() => setEditing(true)}>Edit</button>
            <button type="button" onClick={onRemove}>Delete</button>
          </div>
        </>
      )}
    </li>
  );
}

export interface NotesPanelProps {
  notes: NoteRecord[];
  currentPage: number;
  onShow(page: number, start: number): void;
  onAddPageNote(text: string): void;
  onEditNote(id: string, text: string): void;
  onRemoveNote(id: string): void;
  onDownload(): void;
  onClose(): void;
}

/** The notes, in a panel that floats over the page. Drag it by its header anywhere; resize it from the corner. */
export function NotesPanel({ notes, currentPage, onShow, onAddPageNote, onEditNote, onRemoveNote, onDownload, onClose }: NotesPanelProps) {
  const [frame, setFrame] = useState<Frame>(loadFrame);
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState("");
  const panelRef = useRef<HTMLElement>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const sorted = [...notes].sort(byPlace);

  // Remember the size when the reader resizes the panel from its corner.
  useEffect(() => {
    const el = panelRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      setFrame((f) => {
        const next = { ...f, width: el.offsetWidth, height: el.offsetHeight };
        if (next.width === f.width && next.height === f.height) return f;
        saveFrame(next);
        return next;
      });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Stay reachable when the window gets smaller.
  useEffect(() => {
    const onResize = () => setFrame((f) => clampFrame(f));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  function onPointerDown(e: PointerEvent<HTMLElement>) {
    if ((e.target as Element).closest("button:not(.rd-panel-grip)")) return;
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
      saveFrame(f);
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
      saveFrame(next);
      return next;
    });
  }

  function addPageNote() {
    if (draft.trim() === "") return;
    onAddPageNote(draft.trim());
    setDraft("");
    setComposing(false);
  }

  return (
    <section
      ref={panelRef}
      className="rd-panel"
      aria-label="Notes"
      style={{ left: frame.x, top: frame.y, width: frame.width, height: frame.height }}
    >
      <header className="rd-panel-head" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
        <button type="button" className="rd-panel-grip rd-icon" aria-label="Move notes panel (arrow keys)" title="Drag to move" onKeyDown={onGripKey}>
          <GripHorizontal size={16} aria-hidden="true" />
        </button>
        <h2>
          Notes <span className="rd-count">{notes.length}</span>
        </h2>
        <div className="rd-panel-tools">
          <button type="button" className="rd-icon" aria-label="Download notes as Markdown" title="Download notes as Markdown" onClick={onDownload}>
            <Download size={16} aria-hidden="true" />
          </button>
          <button type="button" className="rd-icon" aria-label="Write a note on this page" title="Write a note on this page" aria-expanded={composing} onClick={() => setComposing((v) => !v)}>
            <Plus size={16} aria-hidden="true" />
          </button>
          <button type="button" className="rd-icon" aria-label="Close notes" title="Close notes" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="rd-panel-body">
        {composing && (
          <div className="rd-compose">
            <textarea
              autoFocus
              aria-label={`Write a note on page ${currentPage}`}
              placeholder={`A note on page ${currentPage}…`}
              rows={3}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) addPageNote();
                if (e.key === "Escape") setComposing(false);
              }}
            />
            <div className="rd-note-actions">
              <button type="button" className="rd-primary" disabled={draft.trim() === ""} onClick={addPageNote}>Save</button>
              <button type="button" onClick={() => setComposing(false)}>Cancel</button>
            </div>
          </div>
        )}
        <ul className="rd-notes">
          {sorted.map((n) => (
            <NoteItem key={n.id} note={n} onShow={() => onShow(n.page, n.start)} onEdit={(text) => onEditNote(n.id, text)} onRemove={() => onRemoveNote(n.id)} />
          ))}
        </ul>
        {sorted.length === 0 && !composing && (
          <p className="rd-panel-empty">No notes yet. Select text and choose Note, or press + for a note on this page.</p>
        )}
      </div>
    </section>
  );
}
