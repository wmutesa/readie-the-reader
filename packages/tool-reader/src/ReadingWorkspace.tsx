import { Bookmark, BookOpen, FileText, Library, Search, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { LibraryFileInfo } from "@readie/storage";
import { usePref } from "./prefs";

export type WorkspaceSection = "Reader" | "Library" | "Saved";
const sections: [WorkspaceSection, LucideIcon][] = [["Reader", BookOpen], ["Library", Library], ["Saved", Bookmark]];
const isSavedList = (value: unknown): value is string[] => Array.isArray(value) && value.every((id) => typeof id === "string");
const title = (file: LibraryFileInfo) => file.name.replace(/\.pdf$/i, "");

interface Props {
  section: WorkspaceSection;
  onSection(section: WorkspaceSection): void;
  files: LibraryFileInfo[];
  recent?: { id: string; lastPage: number };
  onOpen(id: string): void;
  account: ReactNode;
}

export function ReadingWorkspace({ section, onSection, files, recent, onOpen, account }: Props) {
  const [saved, setSaved] = usePref("saved-documents", [], isSavedList);
  const [query, setQuery] = useState("");
  const visible = files.filter((file) => (section !== "Saved" || saved.includes(file.id)) && file.name.toLowerCase().includes(query.trim().toLowerCase()));
  const continuing = files.find((file) => file.id === recent?.id);
  function toggleSaved(id: string) {
    setSaved(saved.includes(id) ? saved.filter((item) => item !== id) : [...saved, id]);
  }

  return (
    <>
      <aside className="rd-workspace-nav" aria-label="Reading workspace">
        <strong className="rd-workspace-brand"><img src="/favicon-r-32.png" alt="" /> Readie</strong>
        <nav aria-label="Workspace views">
          {sections.map(([item, Icon]) => (
            <button key={item} type="button" aria-current={item === section ? "page" : undefined} onClick={() => onSection(item)}>
              <Icon size={17} aria-hidden="true" /> {item}
            </button>
          ))}
        </nav>
        {account}
      </aside>
      {section !== "Reader" && (
        <main className="rd-workspace-library">
          <header>
            <h2>{section === "Library" ? "Your library" : "Saved documents"}</h2>
            <label className="rd-workspace-search"><Search size={17} aria-hidden="true" /><input type="search" aria-label="Search library" placeholder="Search documents" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
          </header>
          {section === "Library" && continuing && recent && !query.trim() && (
            <section className="rd-workspace-continue" aria-label="Continue reading">
              <p>Continue reading</p>
              <h3>{title(continuing)}</h3>
              {continuing.pageCount > 0 && <>
                <progress aria-label="Position in document" value={recent.lastPage} max={continuing.pageCount} />
                <p>Page {recent.lastPage} of {continuing.pageCount}</p>
              </>}
              <button type="button" onClick={() => onOpen(continuing.id)}>Continue reading</button>
            </section>
          )}
          {visible.length ? (
            <ul className="rd-workspace-docs">
              {visible.map((file) => (
                <li key={file.id}>
                  <div className="rd-workspace-doc-heading">
                    <button type="button" onClick={() => onOpen(file.id)}><FileText size={17} aria-hidden="true" /> {title(file)}</button>
                    <button type="button" aria-label={`Save ${title(file)}`} aria-pressed={saved.includes(file.id)} onClick={() => toggleSaved(file.id)}>
                      <Bookmark size={17} aria-hidden="true" fill={saved.includes(file.id) ? "currentColor" : "none"} />
                    </button>
                  </div>
                  <details>
                    <summary>Document details</summary>
                    <p>{(file.sourceType ?? "pdf").toUpperCase()} · {file.pageCount} pages · {new Date(file.addedAt).toLocaleDateString()}</p>
                    {file.sourceUrl && /^https?:\/\//i.test(file.sourceUrl) && <a href={file.sourceUrl} target="_blank" rel="noopener noreferrer">Open original</a>}
                  </details>
                </li>
              ))}
            </ul>
          ) : <p>{query.trim() ? "No matching documents." : section === "Saved" ? "Bookmarked documents appear here." : "Open a document in Reader to add it to your library."}</p>}
        </main>
      )}
    </>
  );
}
