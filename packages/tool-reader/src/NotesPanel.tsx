import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { CircleHelp, Download, GripHorizontal, PanelRight, PictureInPicture2, X } from "lucide-react";
import { NOTES_TEMPLATE, NotesGuide } from "./NotesGuide";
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

export interface NotesPanelProps {
  layout: NotesLayout;
  onLayout(layout: NotesLayout): void;
  text: string;
  ready: boolean;
  saving: boolean;
  onText(text: string): void;
  /** Where the caret was when the notes last had focus, so a quote can go there. */
  caretRef: React.MutableRefObject<number | null>;
  /** Changes when a quote was just inserted: the page takes the focus, caret after the quote. */
  focusRequest: { caret: number; at: number } | null;
  onDownload(): void;
  onClose(): void;
}

const words = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0);

/** The notes: docked at the side, or floating over the page (drag it by its header, resize it from the corner). */
export function NotesPanel(props: NotesPanelProps) {
  const { layout, onLayout, text, ready, saving, onText, caretRef, focusRequest, onDownload, onClose } = props;
  const [frame, setFrame] = useState<Frame>(() => clampFrame(readPref(FRAME_KEY, defaultFrame(), isFrame)));
  const pageRef = useRef<HTMLTextAreaElement>(null);
  // The guide shows by itself the first time (nothing written yet, never dismissed), and from the ? button.
  const [guide, setGuide] = useState(() => !readPref("notes-guide-seen", false, (v): v is boolean => typeof v === "boolean"));
  const closeGuide = () => {
    setGuide(false);
    writePref("notes-guide-seen", true);
    requestAnimationFrame(() => pageRef.current?.focus());
  };
  const useFormat = () => {
    const next = text.trim() === "" ? NOTES_TEMPLATE : `${text.replace(/\s+$/, "")}\n\n${NOTES_TEMPLATE}`;
    onText(next);
    caretRef.current = next.indexOf(":", text.trim() === "" ? 0 : text.length) + 2;
    closeGuide();
  };
  const panelRef = useRef<HTMLElement>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const floating = layout === "floating";

  // A quote was just added from the page: focus the notes with the caret after it.
  useEffect(() => {
    const el = pageRef.current;
    if (!focusRequest || !el) return;
    el.focus();
    el.setSelectionRange(focusRequest.caret, focusRequest.caret);
    const line = el.value.slice(0, focusRequest.caret).split("\n").length;
    el.scrollTop = Math.max(0, line * 26 - el.clientHeight / 2);
  }, [focusRequest]);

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

  const tools: ReactNode = (
    <div className="rd-panel-tools">
      <button type="button" className="rd-icon" aria-label="How to take good notes" title="How to take good notes" aria-pressed={guide} onClick={() => (guide ? closeGuide() : setGuide(true))}>
        <CircleHelp size={16} aria-hidden="true" />
      </button>
      <button type="button" className="rd-icon" aria-label="Download notes as PDF" title="Download notes as PDF" onClick={onDownload}>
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
        <h2>Notes</h2>
        <span className="rd-notes-status" aria-live="polite">{saving ? "Saving…" : text.trim() ? "Saved" : ""}</span>
        {tools}
      </header>

      <div className="rd-panel-body rd-notes-doc">
        {guide && <NotesGuide empty={text.trim() === ""} onUseFormat={useFormat} onClose={closeGuide} />}
        <textarea
          hidden={guide}
          ref={pageRef}
          className="rd-notes-page"
          aria-label="Your notes"
          spellCheck
          disabled={!ready}
          placeholder={"Write your thoughts as you read…\n\nSelect text in the document and choose Note to quote it here."}
          value={text}
          onChange={(e) => {
            onText(e.target.value);
            caretRef.current = e.target.selectionStart;
          }}
          onSelect={(e) => (caretRef.current = e.currentTarget.selectionStart)}
        />
        <p className="rd-notes-foot">{words(text)} {words(text) === 1 ? "word" : "words"} · saves as you type</p>
      </div>
    </section>
  );
}
