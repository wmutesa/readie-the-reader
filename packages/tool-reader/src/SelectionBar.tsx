import { useEffect, useState } from "react";
import { Copy, BookOpen, StickyNote, Trash2 } from "lucide-react";
import type { HighlightColor } from "@prime/storage";
import { HIGHLIGHT_COLORS, HIGHLIGHT_COLOR_NAMES } from "./colors";
import type { Definition } from "./dictionary";
import type { PendingSelection } from "./types";

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));
const isMac = typeof navigator !== "undefined" && /Mac/i.test(navigator.platform || navigator.userAgent);

/** Where a floating bar goes: above the text when there is room, otherwise below it. */
function barStyle(left: number, top: number, bottom: number) {
  const x = clamp(left, 170, window.innerWidth - 170);
  return top > 90 ? { left: x, top, transform: "translate(-50%, calc(-100% - 10px))" } : { left: x, top: bottom + 10, transform: "translateX(-50%)" };
}

function cardStyle(left: number, top: number, bottom: number) {
  const below = top > 90 ? bottom : bottom + 54;
  return { left: clamp(left, 190, window.innerWidth - 190), top: below + 10 };
}

function DefineCard({ term, define, onClose, style }: { term: string; define(text: string): Promise<Definition | null>; onClose(): void; style: React.CSSProperties }) {
  const [result, setResult] = useState<Definition | null | "loading">("loading");
  useEffect(() => {
    let cancelled = false;
    void define(term).then((d) => !cancelled && setResult(d));
    return () => {
      cancelled = true;
    };
  }, [term, define]);

  return (
    <div className="rd-card rd-define" role="dialog" aria-label="Definition" style={style} onMouseDown={(e) => e.preventDefault()}>
      {result === "loading" && <p className="rd-card-hint">Looking up “{term}”…</p>}
      {result === null && <p className="rd-card-hint">No definition found for “{term}”.</p>}
      {result && result !== "loading" && (
        <>
          <p className="rd-define-word">{result.word}</p>
          <ol className="rd-define-senses">
            {result.senses.map((s, i) => (
              <li key={i}>
                <span className="rd-define-pos">{s.pos}</span> {s.gloss}
              </li>
            ))}
          </ol>
        </>
      )}
      <p className="rd-define-source">
        WordNet dictionary, on this site.
        {isMac && " On a Mac you can also Force Click the word, or right-click it and choose Look Up, for Apple's Dictionary."}
      </p>
      <div className="rd-card-actions">
        <button type="button" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}

export interface SelectionBarProps {
  pending: PendingSelection;
  /** Open straight on the note card (used when adding a note to a highlight). */
  startWith?: "bar" | "write";
  onHighlight(color: HighlightColor): void;
  onSaveNote(text: string): void;
  onCopy(): void;
  onDismiss(): void;
  define(text: string): Promise<Definition | null>;
}

/** The small bar over a text selection: four colors, Note, Define, Copy. */
export function SelectionBar({ pending, startWith = "bar", onHighlight, onSaveNote, onCopy, onDismiss, define }: SelectionBarProps) {
  const [mode, setMode] = useState<"bar" | "write" | "define">(startWith);
  const [text, setText] = useState("");
  const quote = pending.pieces.map((p) => p.quote).join(" … ");

  function save() {
    if (text.trim() !== "") onSaveNote(text.trim());
  }

  return (
    <>
      <div
        className="rd-floatbar"
        role="toolbar"
        aria-label="Selected text"
        style={barStyle(pending.left, pending.top, pending.bottom)}
        // Keep the text selection while the bar's buttons are pressed.
        onMouseDown={(e) => e.preventDefault()}
      >
        {HIGHLIGHT_COLOR_NAMES.map((color) => (
          <button key={color} type="button" className="rd-swatch" aria-label={`Highlight ${color}`} title={`Highlight ${color}`} style={{ background: HIGHLIGHT_COLORS[color] }} onClick={() => onHighlight(color)} />
        ))}
        <span className="rd-floatbar-sep" aria-hidden="true" />
        <button type="button" aria-expanded={mode === "write"} onClick={() => setMode(mode === "write" ? "bar" : "write")}>
          <StickyNote size={15} aria-hidden="true" /> Note
        </button>
        <button type="button" aria-expanded={mode === "define"} onClick={() => setMode(mode === "define" ? "bar" : "define")}>
          <BookOpen size={15} aria-hidden="true" /> Define
        </button>
        <button type="button" onClick={onCopy}>
          <Copy size={15} aria-hidden="true" /> Copy
        </button>
      </div>

      {mode === "write" && (
        <div
          className="rd-card"
          role="dialog"
          aria-label="Write a note"
          style={cardStyle(pending.left, pending.top, pending.bottom)}
          onMouseDown={(e) => {
            if (!(e.target instanceof HTMLTextAreaElement)) e.preventDefault();
          }}
        >
          <p className="rd-card-quote">“{quote.length > 140 ? `${quote.slice(0, 140)}…` : quote}”</p>
          <textarea
            autoFocus
            aria-label="Your note"
            placeholder="Write in your own words…"
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
              if (e.key === "Escape") onDismiss();
            }}
          />
          <div className="rd-card-actions">
            <button type="button" className="rd-primary" disabled={text.trim() === ""} onClick={save}>Save note</button>
            <button type="button" onClick={onDismiss}>Cancel</button>
            <span className="rd-card-hint rd-card-kbd">{isMac ? "⌘" : "Ctrl"} + Enter</span>
          </div>
        </div>
      )}

      {mode === "define" && <DefineCard term={quote} define={define} onClose={() => setMode("bar")} style={cardStyle(pending.left, pending.top, pending.bottom)} />}
    </>
  );
}

export interface HighlightBarProps {
  color: HighlightColor;
  left: number;
  top: number;
  bottom: number;
  onColor(color: HighlightColor): void;
  onNote(): void;
  onRemove(): void;
}

/** Shown when the reader clicks a highlight: change its color, add a note, or remove it. */
export function HighlightBar({ color, left, top, bottom, onColor, onNote, onRemove }: HighlightBarProps) {
  return (
    <div className="rd-floatbar" role="toolbar" aria-label="Highlight" style={barStyle(left, top, bottom)} onMouseDown={(e) => e.preventDefault()}>
      {HIGHLIGHT_COLOR_NAMES.map((c) => (
        <button
          key={c}
          type="button"
          className="rd-swatch"
          aria-label={`Make it ${c}`}
          aria-pressed={c === color}
          title={`Make it ${c}`}
          style={{ background: HIGHLIGHT_COLORS[c] }}
          onClick={() => onColor(c)}
        />
      ))}
      <span className="rd-floatbar-sep" aria-hidden="true" />
      <button type="button" onClick={onNote}>
        <StickyNote size={15} aria-hidden="true" /> Note
      </button>
      <button type="button" onClick={onRemove}>
        <Trash2 size={15} aria-hidden="true" /> Remove
      </button>
    </div>
  );
}
