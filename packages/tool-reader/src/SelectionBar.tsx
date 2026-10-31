import { useState } from "react";
import { Segmented } from "@prime/design";
import type { HighlightColor, NoteKind } from "@prime/storage";
import { HIGHLIGHT_COLORS, HIGHLIGHT_COLOR_NAMES } from "./colors";
import type { PendingSelection } from "./types";

export interface SelectionBarProps {
  pending: PendingSelection;
  onHighlight(color: HighlightColor): void;
  onSaveNote(kind: NoteKind, text: string): void;
  onCopy(): void;
  onDismiss(): void;
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));

/** The small bar over a text selection: four colors, Note, Define, Copy, and the writing card. */
export function SelectionBar({ pending, onHighlight, onSaveNote, onCopy, onDismiss }: SelectionBarProps) {
  const [mode, setMode] = useState<"bar" | "write" | "define">("bar");
  const [kind, setKind] = useState<NoteKind>("note");
  const [text, setText] = useState("");

  const x = clamp(pending.left, 160, window.innerWidth - 160);
  const above = pending.top > 72;
  const quote = pending.pieces.map((p) => p.quote).join(" … ");
  const cardTop = (above ? pending.bottom : pending.bottom + 52) + 10;

  function save() {
    if (text.trim() === "") return;
    onSaveNote(kind, text.trim());
  }

  return (
    <>
      <div
        className="rd-selbar"
        role="toolbar"
        aria-label="Selected text"
        style={above ? { left: x, top: pending.top } : { left: x, top: pending.bottom + 10, transform: "translateX(-50%)" }}
        // Keep the text selection while the bar's buttons are pressed.
        onMouseDown={(e) => e.preventDefault()}
      >
        {HIGHLIGHT_COLOR_NAMES.map((color) => (
          <button
            key={color}
            type="button"
            className="rd-dot"
            aria-label={`Highlight ${color}`}
            style={{ background: HIGHLIGHT_COLORS[color] }}
            onClick={() => onHighlight(color)}
          />
        ))}
        <button type="button" aria-expanded={mode === "write"} onClick={() => setMode(mode === "write" ? "bar" : "write")}>Note</button>
        <button type="button" aria-expanded={mode === "define"} onClick={() => setMode(mode === "define" ? "bar" : "define")}>Define</button>
        <button type="button" onClick={onCopy}>Copy</button>
      </div>

      {mode === "write" && (
        <div
          className="rd-card"
          role="dialog"
          aria-label="Write a note"
          style={{ left: clamp(pending.left, 180, window.innerWidth - 180), top: cardTop }}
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
          <div className="rd-card-row">
            <span className="rd-card-label" id="rd-save-as">Save as</span>
            <Segmented
              label="Save as"
              value={kind}
              onChange={setKind}
              options={[
                { value: "note", label: "Note" },
                { value: "comment", label: "Comment" },
              ]}
            />
          </div>
          <p className="rd-card-hint">
            {kind === "note" ? "A note goes to the Notes list in the sidebar." : "A comment stays in the margin beside the line, with replies."}
          </p>
          <div className="rd-card-actions">
            <button type="button" className="rd-primary" disabled={text.trim() === ""} onClick={save}>Save</button>
            <button type="button" onClick={onDismiss}>Cancel</button>
          </div>
        </div>
      )}

      {mode === "define" && (
        <div
          className="rd-card"
          role="dialog"
          aria-label="Definition"
          style={{ left: clamp(pending.left, 180, window.innerWidth - 180), top: cardTop }}
          onMouseDown={(e) => e.preventDefault()}
        >
          <p className="rd-define-term">{quote.length > 80 ? `${quote.slice(0, 80)}…` : quote}</p>
          <p className="rd-card-hint">
            No dictionary is installed yet, and PRIME Reader never sends your text to a website. Definitions will appear here once a local dictionary is added.
          </p>
          <div className="rd-card-actions">
            <button type="button" onClick={() => setMode("bar")}>Close</button>
          </div>
        </div>
      )}
    </>
  );
}
