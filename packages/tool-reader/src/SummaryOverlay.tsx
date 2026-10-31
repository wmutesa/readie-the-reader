import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Overlay, Segmented } from "@prime/design";
import type { SummaryRecord, SummaryScope } from "@prime/storage";
import { wordCount } from "./format";

export interface SummaryOverlayProps {
  open: boolean;
  onClose(): void;
  fileId: string;
  pageCount: number;
  currentPage: number;
  summaries: SummaryRecord[];
  onSave(record: SummaryRecord): Promise<void>;
}

const clampPage = (value: string, pageCount: number, fallback: number) => {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, pageCount) : fallback;
};

function Editor({ fileId, pageCount, currentPage, summaries, onSave }: Omit<SummaryOverlayProps, "open" | "onClose">) {
  const [scope, setScope] = useState<SummaryScope>("page");
  const [from, setFrom] = useState(String(currentPage));
  const [to, setTo] = useState(String(Math.min(pageCount, currentPage + 1)));
  // The text being typed, tagged with the scope it belongs to, so switching scope never mixes drafts.
  const [draft, setDraft] = useState<{ key: string; text: string } | null>(null);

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

  // Save a moment after the reader stops typing, and once more when the overlay closes.
  useEffect(() => {
    if (!dirty) return;
    const timer = setTimeout(() => void save(), 800);
    return () => clearTimeout(timer);
  }, [dirty, save]);

  const latest = useRef({ dirty, save });
  useLayoutEffect(() => {
    latest.current = { dirty, save };
  });
  useEffect(
    () => () => {
      if (latest.current.dirty) void latest.current.save();
    },
    [],
  );

  const words = wordCount(text);

  return (
    <div className="rd-summary">
      <header className="rd-summary-head">
        <h2>Summary</h2>
        <p>Write it in your own words. PRIME Reader never writes or checks it for you.</p>
      </header>

      <div className="rd-summary-scope">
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
          <span className="rd-summary-range">
            <label>
              From
              <input type="number" min={1} max={pageCount} value={from} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label>
              To
              <input type="number" min={1} max={pageCount} value={to} onChange={(e) => setTo(e.target.value)} />
            </label>
            <span>of {pageCount}</span>
          </span>
        )}
      </div>

      <textarea
        className="rd-summary-text"
        aria-label={`Your summary, ${scope === "all" ? "whole document" : `pages ${fromPage} to ${toPage}`}`}
        placeholder="What are the main ideas, and how do they connect?"
        value={text}
        onChange={(e) => setDraft({ key, text: e.target.value })}
      />

      <footer className="rd-summary-foot">
        <span className="rd-summary-count">{words} {words === 1 ? "word" : "words"}</span>
        <span className="rd-summary-status" aria-live="polite">{dirty ? "Unsaved changes" : existing ? "Saved" : ""}</span>
        <span className="rd-summary-actions">
          <button type="button" disabled title="Not available yet">Check my understanding</button>
          <button type="button" className="rd-primary" disabled={!dirty} onClick={() => void save()}>Save draft</button>
        </span>
      </footer>
    </div>
  );
}

/** Add summary: write what you read in your own words, for a page, a range or the whole PDF. */
export function SummaryOverlay({ open, onClose, ...rest }: SummaryOverlayProps) {
  return (
    <Overlay open={open} onClose={onClose} label="Summary">
      <Editor {...rest} />
    </Overlay>
  );
}
