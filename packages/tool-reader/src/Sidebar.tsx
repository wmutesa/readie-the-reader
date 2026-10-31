import { useState } from "react";
import type { HighlightColor, HighlightRecord, NoteRecord } from "@prime/storage";
import { HIGHLIGHT_COLORS, HIGHLIGHT_COLOR_NAMES } from "./colors";
import { locationLabel } from "./format";

export type SidebarTab = "notes" | "comments" | "highlights";

export interface SidebarProps {
  tab: SidebarTab;
  onTab(tab: SidebarTab): void;
  onCollapse(): void;
  currentPage: number;
  pageCount: number;
  notes: NoteRecord[];
  highlights: HighlightRecord[];
  onShow(page: number, start: number): void;
  onAddPageNote(text: string): void;
  onEditNote(id: string, text: string): void;
  onRemoveNote(id: string): void;
  onRemoveHighlight(id: string): void;
  onDownload(): void;
  onAddSummary(): void;
}

const TABS: { id: SidebarTab; label: string }[] = [
  { id: "notes", label: "Notes" },
  { id: "comments", label: "Comments" },
  { id: "highlights", label: "Highlights" },
];

const byPlace = <T extends { page: number; start: number }>(a: T, b: T) => a.page - b.page || a.start - b.start;

function NoteItem({ note, onShow, onEdit, onRemove }: { note: NoteRecord; onShow(): void; onEdit(text: string): void; onRemove(): void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note.text);
  return (
    <li className="rd-item">
      <div className="rd-item-body">
        <p className="rd-item-meta">{locationLabel(note.page, note.line)}</p>
        {note.quote && <p className="rd-item-quote">“{note.quote}”</p>}
        {editing ? (
          <>
            <textarea aria-label="Edit note" rows={3} value={draft} autoFocus onChange={(e) => setDraft(e.target.value)} />
            <div className="rd-item-actions">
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
            <p className="rd-item-text">{note.text}</p>
            <div className="rd-item-actions">
              <button type="button" onClick={onShow}>Show on page</button>
              <button type="button" onClick={() => setEditing(true)}>Edit</button>
              <button type="button" onClick={onRemove}>Delete</button>
            </div>
          </>
        )}
      </div>
    </li>
  );
}

export function Sidebar(props: SidebarProps) {
  const { tab, onTab, currentPage, notes, highlights } = props;
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState("");
  const [scope, setScope] = useState<"page" | "all">("all");
  const [colorFilter, setColorFilter] = useState<HighlightColor | "all">("all");

  const plainNotes = notes.filter((n) => n.kind === "note").sort(byPlace);
  const comments = notes.filter((n) => n.kind === "comment").sort(byPlace);
  const shownHighlights = highlights
    .filter((h) => (colorFilter === "all" || h.color === colorFilter) && (scope === "all" || h.page === currentPage))
    .sort(byPlace);

  function addPageNote() {
    if (draft.trim() === "") return;
    props.onAddPageNote(draft.trim());
    setDraft("");
    setComposing(false);
  }

  return (
    <aside className="rd-sidebar" aria-label="Reader sidebar">
      <div className="rd-sidebar-head">
        <div className="rd-tabs" role="tablist" aria-label="Sidebar sections">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" id={`rd-tab-${t.id}`} aria-selected={tab === t.id} aria-controls="rd-tabpanel" onClick={() => onTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <div className="rd-sidebar-bar">
        <h2>{tab === "notes" ? `Notes · ${plainNotes.length}` : tab === "comments" ? `Comments · ${comments.length}` : `Highlights · ${highlights.length}`}</h2>
        <div className="rd-sidebar-tools">
          {tab === "notes" && (
            <>
              <button type="button" aria-label="Download notes as Markdown" title="Download notes as Markdown" onClick={props.onDownload}>↓</button>
              <button type="button" aria-label="Write a note on this page" title="Write a note on this page" aria-expanded={composing} onClick={() => setComposing((v) => !v)}>+</button>
            </>
          )}
          <button type="button" aria-label="Hide sidebar" title="Hide sidebar" aria-expanded="true" onClick={props.onCollapse}>›</button>
        </div>
      </div>

      <div id="rd-tabpanel" role="tabpanel" aria-labelledby={`rd-tab-${tab}`} className="rd-tabpanel">
        {tab === "notes" && (
          <>
            {composing && (
              <div className="rd-compose">
                <textarea
                  autoFocus
                  aria-label={`Write a note on page ${currentPage}`}
                  placeholder={`Write a note on page ${currentPage}…`}
                  rows={3}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) addPageNote();
                    if (e.key === "Escape") setComposing(false);
                  }}
                />
                <div className="rd-item-actions">
                  <button type="button" disabled={draft.trim() === ""} onClick={addPageNote}>Save</button>
                  <button type="button" onClick={() => setComposing(false)}>Cancel</button>
                </div>
              </div>
            )}
            <ul className="rd-list">
              {plainNotes.map((n) => (
                <NoteItem key={n.id} note={n} onShow={() => props.onShow(n.page, n.start)} onEdit={(text) => props.onEditNote(n.id, text)} onRemove={() => props.onRemoveNote(n.id)} />
              ))}
              {plainNotes.length === 0 && !composing && (
                <li className="rd-empty-list">No notes yet. Select text and choose Note, or press + to write one on this page.</li>
              )}
            </ul>
          </>
        )}

        {tab === "comments" && (
          <ul className="rd-list">
            {comments.map((c) => (
              <li key={c.id} className="rd-item">
                <div className="rd-item-body">
                  <p className="rd-item-meta">
                    {locationLabel(c.page, c.line)} · {c.resolved ? "Resolved" : "Open"}
                    {c.replies.length > 0 && ` · ${c.replies.length} ${c.replies.length === 1 ? "reply" : "replies"}`}
                  </p>
                  <p className="rd-item-quote">“{c.quote}”</p>
                  <p className="rd-item-text">{c.text}</p>
                  <div className="rd-item-actions">
                    <button type="button" onClick={() => props.onShow(c.page, c.start)}>Show on page</button>
                    <button type="button" onClick={() => props.onRemoveNote(c.id)}>Delete</button>
                  </div>
                </div>
              </li>
            ))}
            {comments.length === 0 && <li className="rd-empty-list">No comments yet. Select text, choose Note, and save it as a Comment to keep it in the margin.</li>}
          </ul>
        )}

        {tab === "highlights" && (
          <>
            <div className="rd-filters">
              <div className="rd-segment" role="group" aria-label="Show highlights">
                <button type="button" aria-pressed={scope === "page"} onClick={() => setScope("page")}>This page</button>
                <button type="button" aria-pressed={scope === "all"} onClick={() => setScope("all")}>All pages</button>
              </div>
              <div className="rd-colors" role="group" aria-label="Filter by color">
                <button type="button" aria-pressed={colorFilter === "all"} onClick={() => setColorFilter("all")}>All</button>
                {HIGHLIGHT_COLOR_NAMES.map((color) => (
                  <button
                    key={color}
                    type="button"
                    aria-label={`Show ${color} highlights`}
                    aria-pressed={colorFilter === color}
                    className="rd-dot"
                    style={{ background: HIGHLIGHT_COLORS[color] }}
                    onClick={() => setColorFilter(color)}
                  />
                ))}
              </div>
            </div>
            <ul className="rd-list">
              {shownHighlights.map((h) => (
                <li key={h.id} className="rd-item">
                  <span className="rd-item-dot" style={{ background: HIGHLIGHT_COLORS[h.color] }} aria-hidden="true" />
                  <div className="rd-item-body">
                    <p className="rd-item-quote">“{h.quote}”</p>
                    <p className="rd-item-meta">p. {h.page}</p>
                    <div className="rd-item-actions">
                      <button type="button" onClick={() => props.onShow(h.page, h.start)}>Show on page</button>
                      <button type="button" onClick={() => void navigator.clipboard?.writeText(h.quote)}>Copy</button>
                      <button type="button" onClick={() => props.onRemoveHighlight(h.id)}>Remove</button>
                    </div>
                  </div>
                </li>
              ))}
              {shownHighlights.length === 0 && <li className="rd-empty-list">No highlights here yet. Select text in the PDF to add one.</li>}
            </ul>
          </>
        )}
      </div>

      <div className="rd-sidebar-foot">
        <button type="button" className="rd-primary" onClick={props.onAddSummary}>Add summary</button>
      </div>
    </aside>
  );
}
