import { Archive, Bookmark, House, FileText, ChevronDown, ChevronRight, Library, Plus, PanelLeftClose, PanelLeftOpen, Search, SlidersHorizontal, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { Database, LibraryFileInfo, ReadieSchema, ResearchRecord } from "@readie/storage";
import { ResearchInspector, type ResearchRequest } from "./ResearchInspector";
import { usePref } from "./prefs";

export type WorkspaceSection = "Reader" | "Library" | "Saved";
const sections: [WorkspaceSection, LucideIcon][] = [["Reader", House], ["Library", Library], ["Saved", Bookmark]];
const isSavedList = (value: unknown): value is string[] => Array.isArray(value) && value.every((id) => typeof id === "string");
const title = (file: LibraryFileInfo) => file.name.replace(/\.pdf$/i, "");

interface Props {
  db: Database<ReadieSchema>;
  section: WorkspaceSection;
  onSection(section: WorkspaceSection): void;
  files: LibraryFileInfo[];
  recent?: { id: string; lastPage: number };
  onOpen(id: string, page?: number): void;
  records: ResearchRecord[];
  onRecords(records: ResearchRecord[]): void;
  inspection: ResearchRequest | null;
  onInspect(request: ResearchRequest | null): void;
  account: ReactNode;
}

export function ReadingWorkspace({ db, section, onSection, files, recent, onOpen, account, inspection, onInspect, records, onRecords }: Props) {
  const [saved, setSaved] = usePref("saved-documents", [], isSavedList);
  const [query, setQuery] = useState("");
  const [railQuery, setRailQuery] = useState("");
  const [topic, setTopic] = useState<string | null>(null);
  const [railOpen, setRailOpen] = usePref("workspace-rail-open", true, (value): value is boolean => typeof value === "boolean");
  const [archive, setArchive] = useState(false);
  const byId = new Map(records.map((record) => [record.id, record]));
  const visible = files.filter((file) => {
    const record = byId.get(file.id);
    return (section !== "Saved" || saved.includes(file.id))
      && archive === (record?.status === "Archived")
      && [file.name, ...(record?.tags ?? [])].some((value) => value.toLowerCase().includes(query.trim().toLowerCase()));
  });
  const available = files.filter((file) => byId.get(file.id)?.status !== "Archived");
  const topics = [...new Set(available.flatMap((file) => byId.get(file.id)?.tags ?? []))].sort((a, b) => a.localeCompare(b));
  const activeTopic = topic && topics.includes(topic) ? topic : null;
  const railFiles = available.filter((file) => {
    const tags = byId.get(file.id)?.tags ?? [];
    return (!activeTopic || tags.includes(activeTopic))
      && [file.name, ...tags].some((value) => value.toLowerCase().includes(railQuery.trim().toLowerCase()));
  });
  const current = files.find((file) => file.id === recent?.id);
  const continuing = current && byId.get(current.id)?.status !== "Archived" ? current : undefined;
  const inspected = files.find((file) => file.id === inspection?.id);
  function toggleSaved(id: string) {
    setSaved(saved.includes(id) ? saved.filter((item) => item !== id) : [...saved, id]);
  }

  return (
    <>
      <aside className={`rd-workspace-nav${railOpen ? "" : " rd-workspace-nav--compact"}`} aria-label="Reading workspace">
        <div className="rd-workspace-brand-row">
          <div className="rd-workspace-brand-row-account">{account}</div>
          <button type="button" className="rd-workspace-rail-toggle" aria-label={railOpen ? "Collapse library sidebar" : "Expand library sidebar"} aria-expanded={railOpen} onClick={() => setRailOpen(!railOpen)}>
            {railOpen ? <PanelLeftClose size={17} aria-hidden="true" /> : <PanelLeftOpen size={17} aria-hidden="true" />}
          </button>
        </div>
        <nav aria-label="Workspace views">
          {sections.map(([item, Icon]) => (
            <button key={item} type="button" aria-current={item === section ? "page" : undefined} aria-label={item} title={item} onClick={() => onSection(item)}>
              <Icon size={17} aria-hidden="true" /> <span>{item === "Reader" ? "Home" : item}</span>
            </button>
          ))}
          {section === "Reader" && current && <button type="button" aria-label="Inspector" title="Inspector" onClick={() => onInspect({ id: current.id })}><SlidersHorizontal size={17} aria-hidden="true" /> <span>Inspector</span></button>}
        </nav>
        {railOpen && section === "Reader" && available.length > 0 && (
          <div className="rd-workspace-rail-content">
            <label className="rd-workspace-search"><Search size={15} aria-hidden="true" /><input type="search" aria-label="Find a library document" placeholder="Find in library" value={railQuery} onChange={(event) => setRailQuery(event.target.value)} /></label>
            {topics.length > 0 && (
              <section aria-label="Topics" className="rd-workspace-topics">
                <h2>Themes {current && <button type="button" aria-label="Edit document themes" onClick={() => onInspect({ id: current.id })}><Plus size={15} aria-hidden="true" /></button>}</h2>
                {topics.map((tag) => (
                  <button key={tag} type="button" aria-expanded={activeTopic === tag} onClick={() => setTopic(activeTopic === tag ? null : tag)}>
                    {activeTopic === tag ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}<span>{tag}</span>
                  </button>
                ))}
              </section>
            )}
            <section aria-label="Library documents" className="rd-workspace-files">
              <h2>Documents</h2>
              {railFiles.length ? <ul>{railFiles.map((file) => (
                <li key={file.id}><button type="button" aria-label={`Read ${title(file)}`} title={title(file)} aria-current={current?.id === file.id ? "true" : undefined} onClick={() => onOpen(file.id)}>
                  <FileText size={15} aria-hidden="true" /><span>{title(file)}</span>
                </button></li>
              ))}</ul> : <p>No matching documents.</p>}
            </section>
          </div>
        )}
      </aside>
      {section !== "Reader" && (
        <main className="rd-workspace-library">
          <header>
            <h2>{section === "Library" ? "Your library" : "Saved documents"}</h2>
            <button className="rd-workspace-archive" type="button" aria-pressed={archive} onClick={() => setArchive(!archive)}><Archive size={16} /> Archive</button>
            <label className="rd-workspace-search"><Search size={17} aria-hidden="true" /><input type="search" aria-label="Search library" placeholder="Search titles and tags" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
          </header>
          {section === "Library" && continuing && recent && !archive && !query.trim() && (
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
                  <div className="rd-workspace-doc-meta">
                    <span>{byId.get(file.id)?.status ?? "To read"} · {file.pageCount} pages</span>
                    <button type="button" aria-label={`Inspect ${title(file)}`} onClick={() => onInspect({ id: file.id })}>Inspect</button>
                  </div>
                  {!!byId.get(file.id)?.tags.length && <ul className="rd-workspace-tags">
                    {byId.get(file.id)?.tags.map((tag) => <li key={tag}>{tag}</li>)}
                  </ul>}
                </li>
              ))}
            </ul>
          ) : <p>{query.trim() ? "No matching documents." : archive ? "No archived documents." : section === "Saved" ? "Bookmarked documents appear here." : "Open a document in Reader to add it to your library."}</p>}
        </main>
      )}
      {inspected && <ResearchInspector
        key={`${inspected.id}:${inspection?.capture?.[0]?.id ?? ""}`}
        db={db} file={inspected} files={files} records={records} capture={inspection?.capture}
        onRecords={onRecords} onInspect={(id) => onInspect({ id })}
        onRead={(id, page) => { onInspect(null); onOpen(id, page); }} onClose={() => onInspect(null)}
      />}
    </>
  );
}
