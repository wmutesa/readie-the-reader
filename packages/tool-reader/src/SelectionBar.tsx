import { useEffect, useState } from "react";
import { BookOpen, Copy, Highlighter, StickyNote, Strikethrough, Trash2, Underline, X } from "lucide-react";
import type { ColorTone, HighlightColor, MarkupStyle } from "@prime/storage";
import { ALL_COLORS, fillColor, HIGHLIGHT_COLOR_NAMES, INK_COLORS } from "./colors";
import type { Definition } from "./dictionary";
import { NoteEditor } from "./NoteEditor";
import type { PendingSelection } from "./types";

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));
const isMac = typeof navigator !== "undefined" && /Mac/i.test(navigator.platform || navigator.userAgent);
const BAR_HALF = 300;

/** Where a floating bar goes: above the text when there is room, otherwise below it. */
function barStyle(left: number, top: number, bottom: number) {
  const x = clamp(left, BAR_HALF, window.innerWidth - BAR_HALF);
  return top > 100 ? { left: x, top, transform: "translate(-50%, calc(-100% - 10px))" } : { left: x, top: bottom + 10, transform: "translateX(-50%)" };
}

function cardStyle(left: number, top: number, bottom: number) {
  const below = top > 100 ? bottom : bottom + 54;
  return { left: clamp(left, 200, window.innerWidth - 200), top: below + 10 };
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
      <button type="button" className="rd-icon rd-icon--small rd-card-close" aria-label="Close" onClick={onClose}>
        <X size={14} aria-hidden="true" />
      </button>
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
    </div>
  );
}

function Swatches({ colors = HIGHLIGHT_COLOR_NAMES, tone, current, label, onPick }: { colors?: HighlightColor[]; tone: ColorTone; current?: HighlightColor; label(c: HighlightColor): string; onPick(c: HighlightColor): void }) {
  return (
    <>
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          className="rd-swatch"
          aria-label={label(c)}
          title={label(c)}
          aria-pressed={current === undefined ? undefined : c === current}
          style={{ background: c === "black" ? INK_COLORS.black : fillColor(c, tone), boxShadow: `inset 0 0 0 1px ${INK_COLORS[c]}66` }}
          onClick={() => onPick(c)}
        />
      ))}
    </>
  );
}

export interface SelectionBarProps {
  pending: PendingSelection;
  /** The color used by Underline and Strike (the toolbar's color). */
  color: HighlightColor;
  /** Light or strong, for the highlight swatches (the toolbar's choice). */
  tone: ColorTone;
  /** Open straight on the note card (used when adding a note to a mark). */
  startWith?: "bar" | "write";
  onMark(color: HighlightColor, style: MarkupStyle): void;
  /** Called as the reader types (a moment after typing stops); the first non-empty text creates the note. */
  onNoteText(text: string): void;
  onCopy(): void;
  onDismiss(): void;
  define(text: string): Promise<Definition | null>;
}

/** The small bar over a text selection: colors, underline, strike-through, note, define, copy. */
export function SelectionBar({ pending, color, tone, startWith = "bar", onMark, onNoteText, onCopy, onDismiss, define }: SelectionBarProps) {
  const [mode, setMode] = useState<"bar" | "write" | "define">(startWith);
  const quote = pending.pieces.map((p) => p.quote).join(" … ");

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
        <Swatches tone={tone} label={(c) => `Highlight ${c}`} onPick={(c) => onMark(c, "highlight")} />
        <span className="rd-floatbar-sep" aria-hidden="true" />
        <button type="button" className="rd-icon" aria-label="Underline" title={`Underline (${color})`} onClick={() => onMark(color, "underline")}>
          <Underline size={15} aria-hidden="true" />
        </button>
        <button type="button" className="rd-icon" aria-label="Strike through" title={`Strike through (${color})`} onClick={() => onMark(color, "strike")}>
          <Strikethrough size={15} aria-hidden="true" />
        </button>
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
          onKeyDown={(e) => e.key === "Escape" && onDismiss()}
        >
          <button type="button" className="rd-icon rd-icon--small rd-card-close" aria-label="Done" title="Done (the note is already saved)" onClick={onDismiss}>
            <X size={14} aria-hidden="true" />
          </button>
          <p className="rd-card-quote">“{quote.length > 140 ? `${quote.slice(0, 140)}…` : quote}”</p>
          <NoteEditor value="" label="Your note" placeholder="Type your note — it saves as you type" autoFocus rows={3} onSave={onNoteText} />
        </div>
      )}

      {mode === "define" && <DefineCard term={quote} define={define} onClose={() => setMode("bar")} style={cardStyle(pending.left, pending.top, pending.bottom)} />}
    </>
  );
}

export interface MarkBarProps {
  color: HighlightColor;
  style: MarkupStyle;
  tone: ColorTone;
  onTone(tone: ColorTone): void;
  left: number;
  top: number;
  bottom: number;
  onColor(color: HighlightColor): void;
  onStyle(style: MarkupStyle): void;
  onNote(): void;
  onRemove(): void;
}

/** Shown when the reader clicks a mark: change its color or style, add a note, or remove it. */
export function MarkBar({ color, style, tone, onTone, left, top, bottom, onColor, onStyle, onNote, onRemove }: MarkBarProps) {
  const styles: { value: MarkupStyle; label: string; icon: React.ReactNode }[] = [
    { value: "highlight", label: "Make it a highlight", icon: <Highlighter size={15} aria-hidden="true" /> },
    { value: "underline", label: "Make it an underline", icon: <Underline size={15} aria-hidden="true" /> },
    { value: "strike", label: "Make it a strike-through", icon: <Strikethrough size={15} aria-hidden="true" /> },
  ];
  return (
    <div className="rd-floatbar" role="toolbar" aria-label="Mark" style={barStyle(left, top, bottom)} onMouseDown={(e) => e.preventDefault()}>
      <Swatches colors={style === "highlight" ? HIGHLIGHT_COLOR_NAMES : ALL_COLORS} tone={tone} current={color} label={(c) => `Make it ${c}`} onPick={onColor} />
      {style === "highlight" && (
        <button type="button" className="rd-tone" aria-pressed={tone === "strong"} title={tone === "strong" ? "Make it light" : "Make it strong"} onClick={() => onTone(tone === "strong" ? "light" : "strong")}>
          {tone === "strong" ? "Strong" : "Light"}
        </button>
      )}
      <span className="rd-floatbar-sep" aria-hidden="true" />
      {styles.map((s) => (
        <button key={s.value} type="button" className="rd-icon" aria-label={s.label} title={s.label} aria-pressed={style === s.value} onClick={() => onStyle(s.value)}>
          {s.icon}
        </button>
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
