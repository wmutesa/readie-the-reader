import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { BookOpen, Copy, Link2, StickyNote, X } from "lucide-react";
import { StrikeIcon, UnderlineIcon } from "./icons";
import type { ColorTone, HighlightColor, MarkupStyle } from "@readie/storage";
import { fillColor, HIGHLIGHT_COLOR_NAMES, INK_COLORS } from "./colors";
import type { Definition } from "./dictionary";
import type { PendingSelection } from "./types";

const isMac = typeof navigator !== "undefined" && /Mac/i.test(navigator.platform || navigator.userAgent);

/** The selection on screen: its centre across, its top and bottom edges. */
interface Anchor {
  left: number;
  top: number;
  bottom: number;
}
const MARGIN = 8; // keep floating things this far from the window's edges
const GAP = 10; // and this far from the selection

/**
 * Places an element beside the selection and keeps all of it inside the window. The element is measured
 * (not guessed): above the selection if it fits there, else below, else pinned to the nearer edge.
 */
function fitBeside(el: HTMLElement, anchor: Anchor) {
  const { width, height } = el.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const above = anchor.top - GAP - height;
  const below = anchor.bottom + GAP;
  let top: number;
  if (above >= MARGIN) top = above;
  else if (below + height <= vh - MARGIN) top = below;
  else top = Math.min(Math.max(MARGIN, above), Math.max(MARGIN, vh - height - MARGIN));
  const left = Math.min(Math.max(anchor.left - width / 2, MARGIN), Math.max(MARGIN, vw - width - MARGIN));
  el.style.transform = "none";
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
  el.style.visibility = "visible";
}

/** Keeps a floating element fitted to its selection: when placed, when the window resizes, and when its size changes. */
function useFitted<T extends HTMLElement>(anchor: Anchor) {
  const ref = useRef<T>(null);
  const { left, top, bottom } = anchor;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const run = () => fitBeside(el, { left, top, bottom });
    run();
    const observer = new ResizeObserver(run);
    observer.observe(el);
    window.addEventListener("resize", run);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", run);
    };
  }, [left, top, bottom]);
  return ref;
}

function DefineCard({ term, define, onClose, anchor }: { term: string; define(text: string): Promise<Definition | null>; onClose(): void; anchor: Anchor }) {
  const [result, setResult] = useState<Definition | null | "loading">("loading");
  const ref = useFitted<HTMLDivElement>(anchor);
  useEffect(() => {
    let cancelled = false;
    void define(term).then((d) => !cancelled && setResult(d));
    return () => {
      cancelled = true;
    };
  }, [term, define]);

  return (
    <div ref={ref} className="rd-card rd-define" role="dialog" aria-label="Definition" style={{ visibility: "hidden" }} onMouseDown={(e) => e.preventDefault()}>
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
  onMark(color: HighlightColor, style: MarkupStyle): void;
  /** Quotes the selection into the notes document, ready to write about it. */
  onNote(): void;
  onCopy(): void;
  onConnect?(): void;
  onDismiss(): void;
  define(text: string): Promise<Definition | null>;
}

/** The small bar over a text selection: colors, underline, strike-through, note, define, copy. */
export function SelectionBar({ pending, color, tone, onMark, onNote, onCopy, onConnect, define }: SelectionBarProps) {
  const [mode, setMode] = useState<"bar" | "define">("bar");
  const quote = pending.pieces.map((p) => p.quote).join(" … ");
  const anchor = { left: pending.left, top: pending.top, bottom: pending.bottom };
  const barRef = useFitted<HTMLDivElement>(anchor);

  return (
    <>
      <div
        ref={barRef}
        className="rd-floatbar"
        role="toolbar"
        aria-label="Selected text"
        style={{ visibility: "hidden" }}
        // Keep the text selection while the bar's buttons are pressed.
        onMouseDown={(e) => e.preventDefault()}
      >
        <Swatches tone={tone} label={(c) => `Highlight ${c}`} onPick={(c) => onMark(c, "highlight")} />
        <span className="rd-floatbar-sep" aria-hidden="true" />
        <button type="button" className="rd-icon" aria-label="Underline" title={`Underline (${color})`} onClick={() => onMark(color, "underline")}>
          <UnderlineIcon size={15} aria-hidden="true" />
        </button>
        <button type="button" className="rd-icon" aria-label="Strike through" title={`Strike through (${color})`} onClick={() => onMark(color, "strike")}>
          <StrikeIcon size={15} aria-hidden="true" />
        </button>
        <span className="rd-floatbar-sep" aria-hidden="true" />
        <button type="button" title="Quote this in your notes" onClick={onNote}>
          <StickyNote size={15} aria-hidden="true" /> Note
        </button>
        {onConnect && <button type="button" onClick={onConnect}><Link2 size={15} aria-hidden="true" /> Connect</button>}
        <button type="button" aria-expanded={mode === "define"} onClick={() => setMode(mode === "define" ? "bar" : "define")}>
          <BookOpen size={15} aria-hidden="true" /> Define
        </button>
        <button type="button" onClick={onCopy}>
          <Copy size={15} aria-hidden="true" /> Copy
        </button>
      </div>

      {mode === "define" && <DefineCard term={quote} define={define} onClose={() => setMode("bar")} anchor={anchor} />}
    </>
  );
}
