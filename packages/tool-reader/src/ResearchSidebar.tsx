import { ArrowUp, Copy, History, PanelRightClose, Plus } from "lucide-react";
import { useRef, useState } from "react";
import type { ResearchRecord } from "@readie/storage";

interface Props {
  document: string;
  record?: ResearchRecord;
  onInspect(): void;
  onClose(): void;
  onPage(page: number): void;
  onAdd(text: string): Promise<void>;
}

export function ResearchSidebar({ document, record, onInspect, onClose, onPage, onAdd }: Props) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [entry, setEntry] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const feed = [...(record?.activity.filter((item) => item.kind === "note") ?? [])].reverse();
  return (
    <aside className="rd-research-sidebar" aria-label="Document research">
      <header>
        <button type="button" aria-label="Hide document research" title="Hide research" onClick={onClose}><PanelRightClose size={16} /></button>
        <span title={document}>{document}</span>
        <button type="button" aria-label="New research entry" title="New research entry" onClick={() => input.current?.focus()}><Plus size={16} /></button>
        <button type="button" aria-label="Open research activity" title="Open research inspector" onClick={onInspect}><History size={16} /></button>
      </header>
      <div className="rd-research-feed">
        {feed.length === 0 && !record?.passages.length && <p className="rd-research-feed-empty">Keep a reading log or save a passage from the document.</p>}
        {feed.map((item) => <article key={item.id}><p>{item.text}</p><time dateTime={new Date(item.at).toISOString()}>{new Date(item.at).toLocaleDateString()}</time></article>)}
        {record?.passages.map((passage) => (
          <blockquote key={passage.id}>{passage.quote}<button type="button" onClick={() => onPage(passage.page)}>Page {passage.page}</button></blockquote>
        ))}
      </div>
      {!!feed.length && (
        <div className="rd-research-response-actions">
          <button type="button" aria-label="Copy reading log" title={copied ? "Copied" : "Copy reading log"} onClick={async () => {
            try {
              await navigator.clipboard.writeText(feed.map((item) => item.text).join("\n\n"));
              setCopied(true);
            } catch { setCopied(false); }
          }}><Copy size={17} aria-hidden="true" /></button>
        </div>
      )}
      <form onSubmit={async (event) => {
        event.preventDefault();
        if (!entry.trim() || saving) return;
        setSaving(true);
        setError("");
        try {
          await onAdd(entry.trim());
          setEntry("");
        } catch {
          setError("Couldn’t save the research entry. Try again.");
        } finally {
          setSaving(false);
        }
      }}>
        <div className="rd-research-context"><span aria-hidden="true">@</span><span>{document}</span></div>
        <textarea ref={input} aria-label="Write a research entry" maxLength={2000} value={entry} onChange={(event) => setEntry(event.target.value)} placeholder="Write a thought about this document…" />
        {error && <p role="alert">{error}</p>}
        <div className="rd-research-compose-actions">
          <span>Reading log</span>
          <button type="submit" aria-label="Save research entry" disabled={saving || !entry.trim()}><ArrowUp size={16} /></button>
        </div>
      </form>
    </aside>
  );
}
