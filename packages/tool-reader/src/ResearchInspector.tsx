import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUpRight, GitFork, Link2, Paperclip, X } from "lucide-react";
import {
  CONNECTION_COLORS, CONNECTION_TYPES, READING_PRIORITIES, READING_STATUSES,
  type Database, type LibraryFileInfo, type ReadieSchema, type ResearchPassage, type ResearchRecord,
} from "@readie/storage";
import { newResearch, updateResearch } from "./research";

export interface ResearchRequest {
  id: string;
  capture?: ResearchPassage[];
}

const title = (file: LibraryFileInfo) => file.name.replace(/\.pdf$/i, "");

interface Props {
  db: Database<ReadieSchema>;
  file: LibraryFileInfo;
  files: LibraryFileInfo[];
  records: ResearchRecord[];
  capture?: ResearchPassage[];
  onRecords(records: ResearchRecord[]): void;
  onInspect(id: string): void;
  onRead(id: string, page?: number): void;
  onClose(): void;
}

export function ResearchInspector({ db, file, files, records, capture, onRecords, onInspect, onRead, onClose }: Props) {
  const row = records.find((item) => item.id === file.id) ?? newResearch(file.id);
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState(capture);
  const [tab, setTab] = useState<"fieldwork" | "map">("fieldwork");
  const related = files.filter((item) => row.resources.includes(item.id));
  const backlinks = files.filter((item) => item.id !== file.id && records.some((record) =>
    record.id === item.id && record.resources.includes(file.id)));
  const choices = files.filter((item) => item.id !== file.id && !row.resources.includes(item.id));
  const byPassage = new Map(row.passages.map((passage) => [passage.id, passage]));

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function save(change: (record: ResearchRecord) => ResearchRecord, message: string, kind: "change" | "note" = "change") {
    if (busy) return false;
    setBusy(true);
    setError("");
    try {
      onRecords(await updateResearch(db, file.id, change, message, kind));
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Couldn’t save the change. Please try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function saveProperties(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const status = fields.get("status") as ResearchRecord["status"];
    const priority = fields.get("priority") as ResearchRecord["priority"];
    const reviewDate = String(fields.get("reviewDate"));
    const tags = [...new Set(String(fields.get("tags")).split(",").map((tag) => tag.trim()).filter(Boolean))];
    const changes = [
      status !== row.status && `Status changed to ${status}.`,
      priority !== row.priority && `Priority changed to ${priority}.`,
      reviewDate !== row.reviewDate && (reviewDate ? `Review date set to ${reviewDate}.` : "Review date cleared."),
      tags.join(", ") !== row.tags.join(", ") && (tags.length ? `Tags updated to ${tags.join(", ")}.` : "Tags cleared."),
    ].filter(Boolean);
    if (changes.length) void save((current) => ({ ...current, status, priority, reviewDate, tags }), changes.join(" "));
  }

  function addResource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = String(new FormData(event.currentTarget).get("resource"));
    const resource = choices.find((item) => item.id === id);
    if (!resource) return;
    void save((current) => ({ ...current, resources: [...new Set([...current.resources, id])] }), `Linked ${title(resource)}.`);
  }

  function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const from = String(fields.get("from"));
    const to = String(fields.get("to"));
    if (from === to) {
      setError("Choose two different passages.");
      return;
    }
    const relation = fields.get("relation") as ResearchRecord["connections"][number]["relation"];
    const color = fields.get("color") as ResearchRecord["connections"][number]["color"];
    const marker = String(fields.get("marker")).trim();
    const dashed = fields.has("dashed");
    const edge = { id: crypto.randomUUID(), from, to, relation, color, marker, dashed };
    void save((current) => {
      const ids = new Set(current.passages.map(({ id }) => id));
      if (!ids.has(from) || !ids.has(to)) throw new Error("One of these passages was removed.");
      if (current.connections.some((item) => item.from === from && item.to === to && item.relation === relation)) {
        throw new Error("These passages already have this relationship.");
      }
      return { ...current, connections: [...current.connections, edge] };
    }, `Connected two passages · ${relation}.`);
  }

  async function addNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const note = String(new FormData(form).get("note")).trim();
    if (note && await save((current) => current, note, "note")) form.reset();
  }

  return (
    <dialog ref={dialog} className="rd-research" aria-labelledby="rd-research-title" onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <header className="rd-research-header">
        <div>
          <p>Document inspector · {(file.sourceType ?? "pdf").toUpperCase()} · {file.pageCount} {file.pageCount === 1 ? "page" : "pages"}</p>
          <h2 id="rd-research-title">{title(file)}</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Close document inspector"><X size={19} /></button>
      </header>
      <div className="rd-research-switch" aria-label="Inspector views">
        <button type="button" aria-pressed={tab === "fieldwork"} onClick={() => setTab("fieldwork")}>Research</button>
        <button type="button" aria-pressed={tab === "map"} onClick={() => setTab("map")}><GitFork size={15} /> Connection map</button>
        <button type="button" className="rd-research-read" onClick={() => onRead(file.id)}>Open reader <ArrowUpRight size={15} /></button>
      </div>
      {error && <p className="rd-research-error" role="alert">{error}</p>}
      {tab === "map" ? (
        <section className="rd-research-map" aria-label="Connection map">
          <h3>{title(file)}</h3>
          <div className="rd-research-branches">
            <section><h4>Links out</h4>{related.length ? related.map((item) => <button type="button" key={item.id} onClick={() => onInspect(item.id)}>{title(item)} <ArrowUpRight size={14} /></button>) : <p>No linked documents</p>}</section>
            <section><h4>Backlinks</h4>{backlinks.length ? backlinks.map((item) => <button type="button" key={item.id} onClick={() => onInspect(item.id)}>{title(item)} <ArrowUpRight size={14} /></button>) : <p>No documents link here yet</p>}</section>
          </div>
          <h4>Passage connections</h4>
          {row.connections.length === 0 && <p>Connect two saved passages to see their relationship here.</p>}
          {row.connections.map((edge) => {
            const from = byPassage.get(edge.from);
            const to = byPassage.get(edge.to);
            if (!from || !to) return null;
            return <div key={edge.id} className={`rd-research-edge rd-edge-${edge.color}`}>
              <button type="button" onClick={() => onRead(file.id, from.page)}>Page {from.page}<br />{from.quote}</button>
              <span className={edge.dashed ? "rd-research-edge-dashed" : undefined}>{edge.marker} {edge.relation}</span>
              <button type="button" onClick={() => onRead(file.id, to.page)}>Page {to.page}<br />{to.quote}</button>
              <button type="button" disabled={busy} aria-label={`Remove ${edge.relation} connection from page ${from.page} to page ${to.page}`} onClick={() => void save(
                (current) => ({ ...current, connections: current.connections.filter((item) => item.id !== edge.id) }), "Removed a passage connection.",
              )}><X size={15} /></button>
            </div>;
          })}
        </section>
      ) : (
        <div className="rd-research-content">
          <div className="rd-research-body">
            <section>
              <h3>Passages</h3>
              {draft && <div className="rd-research-capture">
                {draft.map((item) => <blockquote key={item.id}>{item.quote} <small>Page {item.page}</small></blockquote>)}
                <button type="button" disabled={busy} onClick={async () => {
                  if (await save((current) => ({ ...current, passages: [...current.passages, ...draft] }), "Saved a text selection.")) setDraft(undefined);
                }}>Save selected text</button>
                <button type="button" onClick={() => setDraft(undefined)}>Discard selection</button>
              </div>}
              {row.passages.length === 0 && !draft && <p>Select text in the reader and choose Connect to save a passage.</p>}
              {row.passages.length > 0 && <ul className="rd-research-passages">{row.passages.map((item) =>
                <li key={item.id}>
                  <button type="button" onClick={() => onRead(file.id, item.page)}><small>Page {item.page}</small>{item.quote}</button>
                  <button type="button" disabled={busy} aria-label={`Remove passage from page ${item.page}`} onClick={() => void save((current) => ({
                    ...current, passages: current.passages.filter(({ id }) => id !== item.id),
                    connections: current.connections.filter(({ from, to }) => from !== item.id && to !== item.id),
                  }), "Removed a passage and its connections.")}><X size={15} /></button>
                </li>,
              )}</ul>}
              {row.passages.length >= 2 && <form className="rd-research-connect" onSubmit={connect}>
                <h4>Connect two passages</h4>
                <label>From<select name="from" required defaultValue=""><option value="" disabled>Choose a passage</option>{row.passages.map((p) => <option key={p.id} value={p.id}>{p.page} · {p.quote.slice(0, 68)}</option>)}</select></label>
                <label>To<select name="to" required defaultValue=""><option value="" disabled>Choose a passage</option>{row.passages.map((p) => <option key={p.id} value={p.id}>{p.page} · {p.quote.slice(0, 68)}</option>)}</select></label>
                <label>Relationship<select name="relation">{CONNECTION_TYPES.map((type) => <option key={type}>{type}</option>)}</select></label>
                <label>Color<select name="color">{CONNECTION_COLORS.map((color) => <option key={color} value={color}>{color[0]?.toUpperCase()}{color.slice(1)}</option>)}</select></label>
                <label>Emoji or short label<input name="marker" maxLength={12} /></label>
                <label className="rd-research-checkbox"><input type="checkbox" name="dashed" /> Dashed connector</label>
                <button type="submit" disabled={busy}><Link2 size={15} /> Save connection</button>
              </form>}
            </section>
            <section className="rd-research-history">
              <h3>Activity</h3>
              <form onSubmit={(event) => void addNote(event)}>
                <label>Reading log<textarea name="note" required maxLength={2000} placeholder="What did you notice?" /></label>
                <button type="submit" disabled={busy}>Add to reading log</button>
              </form>
              <ol>
                {row.activity.map((entry) => <li key={entry.id} data-kind={entry.kind}><p>{entry.text}</p><time dateTime={new Date(entry.at).toISOString()}>{new Date(entry.at).toLocaleString()}</time></li>)}
                <li><p>Added to library</p><time dateTime={new Date(file.addedAt).toISOString()}>{new Date(file.addedAt).toLocaleDateString()}</time></li>
              </ol>
            </section>
          </div>
          <aside className="rd-research-properties" aria-label="Document properties and resources">
            <h3>Properties</h3>
            <form onSubmit={saveProperties}>
              <label>Status<select name="status" defaultValue={row.status}>{READING_STATUSES.map((value) => <option key={value}>{value}</option>)}</select></label>
              <label>Priority<select name="priority" defaultValue={row.priority}>{READING_PRIORITIES.map((value) => <option key={value}>{value}</option>)}</select></label>
              <label>Review date<input name="reviewDate" type="date" defaultValue={row.reviewDate} /></label>
              <label>Tags<input name="tags" maxLength={240} defaultValue={row.tags.join(", ")} placeholder="Methods, evidence" /></label>
              <button type="submit" disabled={busy}>Save properties</button>
            </form>
            <h3>Resources</h3>
            {file.sourceUrl && /^https?:\/\//i.test(file.sourceUrl) && <a href={file.sourceUrl} target="_blank" rel="noopener noreferrer">Open original <ArrowUpRight size={14} /></a>}
            {related.map((item) => <div key={item.id} className="rd-research-resource">
              <button type="button" onClick={() => onInspect(item.id)}>{title(item)}</button>
              <button type="button" disabled={busy} aria-label={`Unlink ${title(item)}`} onClick={() => void save(
                (current) => ({ ...current, resources: current.resources.filter((id) => id !== item.id) }), `Unlinked ${title(item)}.`,
              )}><X size={15} /></button>
            </div>)}
            {choices.length ? <form onSubmit={addResource}>
              <label>Library document<select name="resource" defaultValue="" required><option value="" disabled>Choose a document</option>{choices.map((item) => <option key={item.id} value={item.id}>{title(item)}</option>)}</select></label>
              <button type="submit" disabled={busy}><Paperclip size={15} /> Link document</button>
            </form> : <p>Import another document into the library to link it here.</p>}
          </aside>
        </div>
      )}
    </dialog>
  );
}
