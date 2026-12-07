import { Archive, Bookmark, House, FileText, ChevronDown, ChevronRight, Library, Plus, PanelLeftClose, PanelLeftOpen, Search, SlidersHorizontal, Headphones, MessageSquarePlus, Share2, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { Database, LibraryFileInfo, ReadieSchema, ResearchRecord } from "@readie/storage";
import { ResearchInspector, type ResearchRequest } from "./ResearchInspector";
import { ThemeCollection } from "./ThemeCollection";
import { WorkspaceActions, type SourceActions } from "./WorkspaceHome";
import { usePref } from "./prefs";

export type WorkspaceSection = "Reader" | "Home" | "Library" | "Saved" | "Theme";
const sections: [WorkspaceSection, LucideIcon][] = [["Home", House], ["Library", Library]];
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
  header: ReactNode;
  home: ReactNode;
  sourceActions: SourceActions;
}

export function ReadingWorkspace({ db, section, onSection, files, recent, onOpen, account, inspection, onInspect, records, onRecords, header, home, sourceActions }: Props) {
  const [saved, setSaved] = usePref("saved-documents", [], isSavedList);
  const [query, setQuery] = useState("");
  const [railQuery, setRailQuery] = useState("");
  const [topic, setTopic] = useState<string | null>(null);
  const [railOpen, setRailOpen] = usePref("workspace-rail-open", true, (value): value is boolean => typeof value === "boolean");
  const [archive, setArchive] = useState(false);
  const [shareStatus, setShareStatus] = useState("");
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
  const themedFiles = activeTopic ? available.filter((file) => byId.get(file.id)?.tags.includes(activeTopic)) : [];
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
            <button key={item} type="button" aria-current={item === section || (item === "Home" && section === "Reader" && !current) || (item === "Library" && section === "Saved") ? "page" : undefined} aria-label={item} title={item} onClick={() => onSection(item === "Home" && !home ? "Reader" : item)}>
              <Icon size={17} aria-hidden="true" /> <span>{item}</span>
            </button>
          ))}
          {section === "Reader" && current && <button type="button" aria-label="Inspector" title="Inspector" onClick={() => onInspect({ id: current.id })}><SlidersHorizontal size={17} aria-hidden="true" /> <span>Inspector</span></button>}
        </nav>
        {railOpen && (
          <div className="rd-workspace-rail-content">
            <label className="rd-workspace-search"><Search size={15} aria-hidden="true" /><input type="search" aria-label="Find a library document" placeholder="Find in library" value={railQuery} onChange={(event) => setRailQuery(event.target.value)} /></label>
            {topics.length > 0 && (
              <section aria-label="Topics" className="rd-workspace-topics">
                <h2>Themes {current && <button type="button" aria-label="Edit document themes" onClick={() => onInspect({ id: current.id })}><Plus size={15} aria-hidden="true" /></button>}</h2>
                {topics.map((tag) => (
                  <button key={tag} type="button" aria-expanded={activeTopic === tag} onClick={() => {
                    const next = activeTopic === tag && section === "Theme" ? null : tag;
                    setTopic(next);
                    onSection(next ? "Theme" : "Library");
                  }}>
                    {activeTopic === tag ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}<span>{tag}</span>
                  </button>
                ))}
              </section>
            )}
            {section === "Reader" && available.length > 0 && <section aria-label="Library documents" className="rd-workspace-files">
              <h2>Documents</h2>
              {railFiles.length ? <ul>{railFiles.map((file) => (
                <li key={file.id}><button type="button" aria-label={`Read ${title(file)}`} title={title(file)} aria-current={current?.id === file.id ? "true" : undefined} onClick={() => onOpen(file.id)}>
                  <FileText size={15} aria-hidden="true" /><span>{title(file)}</span>
                </button></li>
              ))}</ul> : <p>No matching documents.</p>}
            </section>}
          </div>
        )}
        <div className="rd-workspace-support">
          <button type="button" onClick={async () => {
            try {
              await navigator.clipboard.writeText("https://readie.engineering-willy-mutesa.workers.dev/");
              setShareStatus("Readie link copied.");
            } catch { setShareStatus("Couldn’t copy the Readie link."); }
          }}><Share2 size={17} aria-hidden="true" /><span>Share Readie</span></button>
          <a href="https://github.com/wmutesa/readie-the-reader/issues/new" target="_blank" rel="noreferrer"><MessageSquarePlus size={17} aria-hidden="true" /><span>Feedback</span></a>
          <a href="https://github.com/wmutesa/readie-the-reader/blob/main/SUPPORT.md" target="_blank" rel="noreferrer"><Headphones size={17} aria-hidden="true" /><span>Support</span></a>
          <span className="visually-hidden" role="status">{shareStatus}</span>
        </div>
      </aside>
      {section !== "Reader" && (
        <div className="rd-workspace-destination">
        {(section !== "Theme" || !activeTopic) && header}
        {section === "Home" ? <main className="rd-workspace-home-destination">{home}</main>
          : section === "Theme" && activeTopic ? <ThemeCollection key={activeTopic} db={db} theme={activeTopic} files={themedFiles} records={records} header={header} onOpen={onOpen} onLibrary={() => onSection("Library")} />
          : <main className="rd-workspace-library">
          <header>
            <p>Your research</p>
            <h2>{section === "Saved" ? "Saved documents" : "Library"}</h2>
            <p>Browse your sources or open a document in the reader.</p>
          </header>
          <WorkspaceActions {...sourceActions} />
          <div className="rd-workspace-library-controls">
            <h3>Sources</h3>
            <label className="rd-workspace-search"><Search size={17} aria-hidden="true" /><input type="search" aria-label="Search library" placeholder="Search titles and tags" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
            <button type="button" className="rd-workspace-archive" aria-pressed={section === "Saved"} onClick={() => onSection(section === "Saved" ? "Library" : "Saved")}><Bookmark size={16} /> Saved</button>
            <button className="rd-workspace-archive" type="button" aria-pressed={archive} onClick={() => setArchive(!archive)}><Archive size={16} /> Archive</button>
          </div>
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
          {section === "Library" && continuing && recent && !archive && !query.trim() && (
            <button type="button" className="rd-workspace-resume" onClick={() => onOpen(continuing.id)}>Continue reading · {title(continuing)} · Page {recent.lastPage}</button>
          )}
        </main>}
        </div>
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
