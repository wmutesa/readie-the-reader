import { ArrowUp, BookOpen, FileInput, Paperclip, Plus, Upload } from "lucide-react";
import { useRef, useState } from "react";
import type { LibraryFileInfo } from "@readie/storage";
import { ACCEPTED_FILES } from "./fileTypes";
import { LinkForm } from "./LinkForm";
import { docTitle } from "./notesDoc";

export interface SourceActions {
  onImport(files: File[]): void;
  onOpenLink(url: string): void;
  onLearn(): void;
  busy: boolean;
}

export function WorkspaceActions({ onImport, onOpenLink, onLearn, busy }: SourceActions) {
  const upload = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<"link" | "create" | null>(null);

  return (
    <div className="rd-workspace-source-actions">
      <div className="rd-workspace-action-row">
        <button type="button" aria-label="Open file" onClick={() => upload.current?.click()} disabled={busy}><Upload size={18} aria-hidden="true" /> Upload</button>
        <button type="button" aria-label="Open link" aria-expanded={form === "link"} disabled={busy} onClick={() => setForm(form === "link" ? null : "link")}><FileInput size={18} aria-hidden="true" /> Import</button>
        <button type="button" aria-expanded={form === "create"} disabled={busy} onClick={() => setForm(form === "create" ? null : "create")}><Plus size={18} aria-hidden="true" /> Create</button>
        <button type="button" onClick={onLearn}><BookOpen size={18} aria-hidden="true" /> Learn</button>
      </div>
      <input type="file" hidden multiple ref={upload} accept={ACCEPTED_FILES} aria-label="Upload source files" onChange={(event) => {
        const files = Array.from(event.target.files ?? []);
        if (files.length) onImport(files);
        event.target.value = "";
      }} />
      {form === "link" && <LinkForm autoFocus showTabShortcut onOpen={(url) => { setForm(null); onOpenLink(url); }} />}
      {form === "create" && (
        <form className="rd-link-form" onSubmit={(event) => {
          event.preventDefault();
          const title = new FormData(event.currentTarget).get("title")?.toString().trim();
          if (!title) return;
          setForm(null);
          onImport([new File([title], `${title}.txt`, { type: "text/plain" })]);
        }}>
          <input name="title" aria-label="New source title" placeholder="Name your new source" maxLength={160} required autoFocus />
          <button type="submit">Create source</button>
        </form>
      )}
    </div>
  );
}

interface Props extends SourceActions {
  files: LibraryFileInfo[];
  onOpen(id: string): void;
  onSample(): void;
  onLibrary(): void;
  onRestore?(file: File): void;
}

export function WorkspaceHome({ files, onOpen, onSample, onLibrary, onRestore, ...actions }: Props) {
  const [query, setQuery] = useState("");
  const backup = useRef<HTMLInputElement>(null);
  const term = query.trim().toLowerCase();
  const matches = term ? files.filter((file) => file.name.toLowerCase().includes(term)).slice(0, 6) : [];
  return (
    <div className="rd-workspace-home">
      <div className="rd-workspace-welcome">
        <h2><span>Welcome to Readie.</span> Ready to make research breakthroughs?</h2>
        <div className="rd-workspace-home-search">
          <form onSubmit={(event) => {
            event.preventDefault();
            if (matches[0]) onOpen(matches[0].id);
          }} onKeyDown={(event) => { if (event.key === "Escape") setQuery(""); }}>
            <div className="rd-workspace-scope"><span aria-hidden="true">@</span><span>Whole library</span></div>
            <input type="search" aria-label="Search your sources" placeholder="Search across your library…" value={query} onChange={(event) => setQuery(event.target.value)} />
            <div className="rd-workspace-home-search-actions">
              <button type="button" onClick={onLibrary}><Paperclip size={17} aria-hidden="true" /> Browse sources</button>
              <button type="submit" aria-label="Open first matching source" disabled={!matches.length}><ArrowUp size={20} aria-hidden="true" /></button>
            </div>
          </form>
          {term && (
            <div className="rd-workspace-search-results">
              {matches.length ? <ul>{matches.map((file) => (
                <li key={file.id}><button type="button" onClick={() => onOpen(file.id)}>{docTitle(file.name)}</button></li>
              ))}</ul> : <p>No matching sources.</p>}
            </div>
          )}
        </div>
        <WorkspaceActions {...actions} />
        <div className="rd-workspace-home-utilities">
          <button type="button" className="rd-workspace-sample" onClick={onSample} disabled={actions.busy}>Try a sample paper</button>
          {onRestore && <button type="button" className="rd-workspace-sample" onClick={() => backup.current?.click()} disabled={actions.busy}>Restore library backup</button>}
          {onRestore && <input type="file" ref={backup} hidden accept=".zip,.readie-backup" aria-label="Choose a Readie library backup" onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onRestore(file);
            event.target.value = "";
          }} />}
        </div>
      </div>
    </div>
  );
}
