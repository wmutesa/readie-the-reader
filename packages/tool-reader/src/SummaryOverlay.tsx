import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Overlay, Segmented } from "@prime/design";
import type { SummaryRecord, SummaryScope } from "@prime/storage";
import { wordCount } from "./format";

export interface SummaryOverlayProps {
  open: boolean;
  onClose(): void;
  fileId: string;
  /** The document's title (from the PDF, or its file name). */
  docTitle: string;
  docAuthor?: string;
  pageCount: number;
  currentPage: number;
  summaries: SummaryRecord[];
  onSave(record: SummaryRecord): Promise<void>;
}

const clampPage = (value: string, pageCount: number, fallback: number) => {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, pageCount) : fallback;
};

function scopeLabel(scope: SummaryScope, from: number, to: number) {
  if (scope === "all") return "Whole document";
  if (scope === "page" || from === to) return `Page ${from}`;
  return `Pages ${from}–${to}`;
}

function Editor({ fileId, docTitle, docAuthor, pageCount, currentPage, summaries, onSave, onClose }: Omit<SummaryOverlayProps, "open">) {
  const [scope, setScope] = useState<SummaryScope>("page");
  const [from, setFrom] = useState(String(currentPage));
  const [to, setTo] = useState(String(Math.min(pageCount, currentPage + 1)));
  // The text being typed, tagged with the scope it belongs to, so switching scope never mixes drafts.
  const [draft, setDraft] = useState<{ key: string; text: string } | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const [openedAt] = useState(() => Date.now());

  let fromPage = currentPage;
  let toPage = currentPage;
  if (scope === "all") {
    fromPage = 1;
    toPage = pageCount;
  } else if (scope === "range") {
    fromPage = clampPage(from, pageCount, 1);
    toPage = Math.max(fromPage, clampPage(to, pageCount, fromPage));
  }
  const key = `${fileId}:${scope}:${fromPage}-${toPage}`;
  const existing = summaries.find((s) => s.id === key);
  const saved = existing?.text ?? "";
  const text = draft && draft.key === key ? draft.text : saved;
  const dirty = draft !== null && draft.key === key && draft.text !== saved;

  const save = useCallback(async () => {
    const record: SummaryRecord = { id: key, fileId, scope, fromPage, toPage, text, updatedAt: Date.now() };
    await onSave(record);
    setDraft((d) => (d && d.key === key && d.text === text ? null : d));
  }, [key, fileId, scope, fromPage, toPage, text, onSave]);

  // Saves a moment after typing stops, and once more when the overlay closes.
  useEffect(() => {
    if (!dirty) return;
    const timer = setTimeout(() => void save(), 600);
    return () => clearTimeout(timer);
  }, [dirty, save]);

  const latest = useRef({ dirty, save });
  useLayoutEffect(() => {
    latest.current = { dirty, save };
    // The paper grows with what you write.
    const el = bodyRef.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = `${Math.max(el.scrollHeight, 320)}px`;
    }
  });
  useEffect(
    () => () => {
      if (latest.current.dirty) void latest.current.save();
    },
    [],
  );

  const words = wordCount(text);
  const date = new Date(existing?.updatedAt ?? openedAt).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

  return (
    // A click anywhere around the paper (not on it) closes the summary; it is already saved.
    <div
      className="rd-sum"
      onMouseDown={(e) => {
        if (!(e.target as Element).closest(".rd-sum-paper")) onClose();
      }}
    >
      <article className="rd-sum-paper" aria-label="Summary page">
      <div className="rd-sum-bar">
          <Segmented<SummaryScope>
            label="Summary of"
            value={scope}
            onChange={setScope}
            options={[
              { value: "page", label: `Page ${currentPage}` },
              { value: "range", label: "Page range" },
              { value: "all", label: "Whole document" },
            ]}
          />
          {scope === "range" && (
            <span className="rd-sum-range">
              <label>
                From <input type="number" min={1} max={pageCount} value={from} onChange={(e) => setFrom(e.target.value)} />
              </label>
              <label>
                to <input type="number" min={1} max={pageCount} value={to} onChange={(e) => setTo(e.target.value)} />
              </label>
              <span>of {pageCount}</span>
            </span>
          )}
          <span className="rd-sum-status" aria-live="polite">{dirty ? "Saving…" : existing ? "Saved" : "Saves as you type"}</span>
        </div>
        <p className="rd-sum-kicker">Summary</p>
        <h2 className="rd-sum-title">{docTitle}</h2>
        {docAuthor && <p className="rd-sum-author">{docAuthor}</p>}
        <p className="rd-sum-meta">
          <span>{scopeLabel(scope, fromPage, toPage)}</span>
          <span aria-hidden="true">·</span>
          <span>{date}</span>
          <span aria-hidden="true">·</span>
          <span>{words} {words === 1 ? "word" : "words"}</span>
        </p>
        <hr className="rd-sum-rule" />
        <textarea
          ref={bodyRef}
          className="rd-sum-body"
          aria-label={`Your summary, ${scope === "all" ? "whole document" : `pages ${fromPage} to ${toPage}`}`}
          placeholder="State the main argument in your own words. What does the author claim, on what evidence, and what follows from it?"
          value={text}
          onChange={(e) => setDraft({ key, text: e.target.value })}
        />
        <footer className="rd-sum-foot">
          <span>Written in your own words.</span>
          <span>{scopeLabel(scope, fromPage, toPage)}</span>
        </footer>
      </article>
    </div>
  );
}

/** Add summary: a paper page where you summarise a page, a page range or the whole PDF in your own words. */
export function SummaryOverlay({ open, onClose, ...rest }: SummaryOverlayProps) {
  return (
    <Overlay open={open} onClose={onClose} label="Summary">
      <Editor {...rest} onClose={onClose} />
    </Overlay>
  );
}
