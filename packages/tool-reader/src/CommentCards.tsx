import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { NoteRecord } from "@prime/storage";
import { relativeTime } from "./format";

export interface CommentActions {
  resolve(id: string, resolved: boolean): void;
  reply(id: string, text: string): void;
  remove(id: string): void;
}

export interface MarginEntry {
  note: NoteRecord;
  /** Where the commented text starts, in page pixels from the top of the page. */
  top: number;
  /** Right edge and vertical middle of the commented text, for the connector line. null when the text was not found. */
  anchor: { right: number; mid: number } | null;
}

const GAP = 8;

function CommentCard({ note, actions }: { note: NoteRecord; actions: CommentActions }) {
  const [replying, setReplying] = useState(false);
  const [draft, setDraft] = useState("");

  if (note.resolved) {
    return (
      <div className="rd-comment rd-comment--resolved">
        <span>✓ Resolved</span>
        <button type="button" onClick={() => actions.resolve(note.id, false)}>Reopen</button>
        <button type="button" aria-label="Delete comment" onClick={() => actions.remove(note.id)}>Delete</button>
      </div>
    );
  }

  function send() {
    const text = draft.trim();
    if (!text) return;
    actions.reply(note.id, text);
    setDraft("");
    setReplying(false);
  }

  return (
    <article className="rd-comment" aria-label="Comment">
      <header className="rd-comment-head">
        <span className="rd-avatar" aria-hidden="true">Y</span>
        <span className="rd-comment-who">You</span>
        <time className="rd-comment-time" dateTime={new Date(note.createdAt).toISOString()}>
          {relativeTime(note.createdAt)}
        </time>
        <button type="button" className="rd-comment-resolve" aria-label="Resolve comment" title="Resolve" onClick={() => actions.resolve(note.id, true)}>✓</button>
        <button type="button" className="rd-comment-delete" aria-label="Delete comment" title="Delete" onClick={() => actions.remove(note.id)}>×</button>
      </header>
      {note.quote && <p className="rd-comment-quote">“{note.quote}”</p>}
      <p className="rd-comment-text">{note.text}</p>
      {note.replies.map((reply) => (
        <div key={reply.id} className="rd-reply">
          <span className="rd-comment-who">You</span>
          <time className="rd-comment-time" dateTime={new Date(reply.createdAt).toISOString()}>{relativeTime(reply.createdAt)}</time>
          <p>{reply.text}</p>
        </div>
      ))}
      {replying ? (
        <div className="rd-reply-box">
          <textarea
            autoFocus
            aria-label="Write a reply"
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send();
              if (e.key === "Escape") setReplying(false);
            }}
          />
          <div className="rd-reply-actions">
            <button type="button" onClick={send} disabled={draft.trim() === ""}>Send</button>
            <button type="button" onClick={() => setReplying(false)}>Cancel</button>
          </div>
        </div>
      ) : (
        <button type="button" className="rd-reply-open" onClick={() => setReplying(true)}>Reply</button>
      )}
    </article>
  );
}

/**
 * The comments of one page, in a column beside it. Each card sits level with its text and is
 * pushed down just enough not to overlap the one above. A line joins a card to its text.
 *
 * Positions are written straight onto the elements (not kept in state), because they depend on
 * the cards' real heights, which change when a reply box opens.
 */
export function MarginComments({ entries, pageWidth, actions }: { entries: MarginEntry[]; pageWidth: number; actions: CommentActions }) {
  const slots = useRef(new Map<string, HTMLElement>());
  const paths = useRef(new Map<string, SVGPathElement>());
  const latest = useRef({ entries, pageWidth });
  const columnLeft = pageWidth + 24;

  const restack = useRef(() => {
    const { entries: current, pageWidth: width } = latest.current;
    let cursor = 0;
    for (const entry of [...current].sort((a, b) => a.top - b.top)) {
      const slot = slots.current.get(entry.note.id);
      if (!slot) continue;
      const top = Math.max(entry.top, cursor);
      slot.style.top = `${top}px`;
      cursor = top + slot.offsetHeight + GAP;
      const path = paths.current.get(entry.note.id);
      if (path && entry.anchor) {
        path.setAttribute("d", `M ${entry.anchor.right} ${entry.anchor.mid} H ${width + 10} L ${width + 24} ${top + 16}`);
      }
    }
  });

  useLayoutEffect(() => {
    latest.current = { entries, pageWidth };
    restack.current();
  });

  // Re-stack when a card changes size.
  const ids = entries.map((e) => e.note.id).join(",");
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => restack.current());
    slots.current.forEach((slot) => observer.observe(slot));
    return () => observer.disconnect();
  }, [ids]);

  if (entries.length === 0) return null;

  return (
    <div className="rd-margin">
      <svg className="rd-connectors" width="1" height="1" aria-hidden="true">
        {entries.map(({ note, anchor, top }) =>
          anchor ? (
            <path
              key={note.id}
              className={note.resolved ? "rd-connector rd-connector--resolved" : "rd-connector"}
              d={`M ${anchor.right} ${anchor.mid} H ${pageWidth + 10} L ${columnLeft} ${top + 16}`}
              ref={(el) => {
                if (el) paths.current.set(note.id, el);
                else paths.current.delete(note.id);
              }}
            />
          ) : null,
        )}
      </svg>
      {entries.map(({ note, top }) => (
        <div
          key={note.id}
          className="rd-comment-slot"
          style={{ left: columnLeft, top }}
          ref={(el) => {
            if (el) slots.current.set(note.id, el);
            else slots.current.delete(note.id);
          }}
        >
          <CommentCard note={note} actions={actions} />
        </div>
      ))}
    </div>
  );
}
