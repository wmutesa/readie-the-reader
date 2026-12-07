import { ArrowLeft, ArrowRight, Search } from "lucide-react";
import { useState } from "react";
import type { LibraryFileInfo } from "@readie/storage";
import { docTitle } from "./notesDoc";

interface Props {
  files: LibraryFileInfo[];
  activeId?: string;
  onOpen(id: string): void;
}

export function WorkspaceHeader({ files, activeId, onOpen }: Props) {
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const result = term ? files.filter((file) => file.name.toLowerCase().includes(term)).slice(0, 8) : [];
  const index = files.findIndex((file) => file.id === activeId);
  const previous = index > 0 ? files[index - 1] : undefined;
  const next = index >= 0 ? files[index + 1] : undefined;
  function choose(id: string) {
    setQuery("");
    onOpen(id);
  }

  return (
    <div className="rd-workspace-header">
      <div className="rd-workspace-history">
        <button type="button" aria-label="Previous library document" disabled={!previous} onClick={() => previous && choose(previous.id)}><ArrowLeft size={16} /></button>
        <button type="button" aria-label="Next library document" disabled={!next} onClick={() => next && choose(next.id)}><ArrowRight size={16} /></button>
      </div>
      <form className="rd-workspace-global-search" onSubmit={(event) => {
        event.preventDefault();
        if (result[0]) choose(result[0].id);
      }} onKeyDown={(event) => { if (event.key === "Escape") setQuery(""); }}>
        <label>
          <input type="search" aria-label="Search workspace" value={query} onChange={(event) => setQuery(event.target.value)} />
          {!query && <span className="rd-workspace-search-prompt" aria-hidden="true"><Search size={15} /> Search</span>}
        </label>
        {term && <div className="rd-workspace-search-results">
          {result.length ? <ul>{result.map((file) => <li key={file.id}><button type="button" onClick={() => choose(file.id)}>{docTitle(file.name)}</button></li>)}</ul> : <p>No matching documents.</p>}
        </div>}
      </form>
    </div>
  );
}
