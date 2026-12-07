import { Archive, FileText, Highlighter, MessageSquareText, PanelRightClose, PanelRightOpen } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import type { Database, HighlightRecord, LibraryFileInfo, NotebookRecord, ReadieSchema, ResearchRecord } from "@readie/storage";
import { docTitle, notesPlainText, notesToHtml } from "./notesDoc";

const TABS = { Sources: Archive, Notes: FileText, Annotations: Highlighter, Research: MessageSquareText };
type Tab = keyof typeof TABS;

interface Props {
  db: Database<ReadieSchema>;
  theme: string;
  files: LibraryFileInfo[];
  records: ResearchRecord[];
  header: ReactNode;
  onOpen(id: string, page?: number): void;
  onLibrary(): void;
}

export function ThemeCollection({ db, theme, files, records, header, onOpen, onLibrary }: Props) {
  const [tab, setTab] = useState<Tab>("Notes");
  const [overviewOpen, setOverviewOpen] = useState(true);
  const [notebooks, setNotebooks] = useState<NotebookRecord[]>([]);
  const [marks, setMarks] = useState<HighlightRecord[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    void Promise.all([db.collection("notebooks").list(), db.collection("highlights").list()]).then(([notes, highlights]) => {
      if (live) { setNotebooks(notes); setMarks(highlights); setFailed(false); }
    }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [db]);
  const names = new Map(files.map((file) => [file.id, docTitle(file.name)]));
  const notes = notebooks.filter((item) => names.has(item.fileId) && notesPlainText(item.text).trim());
  const annotations = marks.filter((item) => names.has(item.fileId));
  const readingLog = records.filter((record) => names.has(record.id)).flatMap((record) =>
    record.activity.filter((entry) => entry.kind === "note").map((entry) => ({ ...entry, fileId: record.id })),
  ).sort((a, b) => b.at - a.at);

  return (
    <div className="rd-theme-collection">
      <div className="rd-theme-main">
        {header}
        <main className="rd-theme-main">
          <div className="rd-theme-heading">
            <div className="rd-theme-breadcrumbs">
              <button type="button" onClick={onLibrary}>Library</button><span aria-hidden="true">›</span><span>{theme}</span>
              {!overviewOpen && <button type="button" className="rd-theme-overview-toggle" aria-label="Show theme overview" onClick={() => setOverviewOpen(true)}><PanelRightOpen size={18} /></button>}
            </div>
            <h1>{theme}</h1>
          </div>
          <div className="rd-theme-tabs" role="group" aria-label="Theme views">
            {(Object.keys(TABS) as Tab[]).map((value) => {
              const Icon = TABS[value];
              return <button type="button" key={value} aria-pressed={tab === value} onClick={() => setTab(value)}><Icon size={17} aria-hidden="true" />{value}</button>;
            })}
          </div>
          <section className="rd-theme-content" aria-label={tab}>
            {failed && <p role="alert">The saved notes and annotations couldn’t be loaded.</p>}
            {tab === "Sources" && files.map((file) => <button type="button" key={file.id} onClick={() => onOpen(file.id)}><FileText size={18} aria-hidden="true" />{docTitle(file.name)}</button>)}
            {tab === "Notes" && (notes.length ? notes.map((item) => (
              <article key={item.id}>
                <button type="button" onClick={() => onOpen(item.fileId)}><FileText size={18} aria-hidden="true" />{names.get(item.fileId)}</button>
                <div className="rd-theme-note" dangerouslySetInnerHTML={{ __html: notesToHtml(item.text) }} />
              </article>
            )) : <p>Notes from documents in this theme will appear here.</p>)}
            {tab === "Annotations" && (annotations.length ? annotations.map((item) => (
              <article key={item.id}>
                <button type="button" onClick={() => onOpen(item.fileId, item.page)}>{names.get(item.fileId)} · Page {item.page}</button>
                <blockquote>{item.quote}</blockquote>
              </article>
            )) : <p>Highlights from documents in this theme will appear here.</p>)}
            {tab === "Research" && (readingLog.length ? readingLog.map((entry) => (
              <article key={entry.id}>
                <button type="button" onClick={() => onOpen(entry.fileId)}>{names.get(entry.fileId)}</button>
                <p>{entry.text}</p>
              </article>
            )) : <p>Reading log entries from this theme will appear here.</p>)}
          </section>
        </main>
      </div>
      {overviewOpen && <aside className="rd-theme-overview" aria-label="Theme overview">
        <header>
          <button type="button" aria-label="Hide theme overview" onClick={() => setOverviewOpen(false)}><PanelRightClose size={18} /></button>
          <span>Theme overview</span>
        </header>
        <div className="rd-theme-overview-content">
          <h2>Sources</h2>
          <ul>
            {files.map((file) => <li key={file.id}><button type="button" onClick={() => onOpen(file.id)}><FileText size={17} aria-hidden="true" />{names.get(file.id)}</button></li>)}
          </ul>
          {readingLog.length > 0 && <>
            <h2>Recent reading log</h2>
            <ul>
              {readingLog.slice(0, 4).map((entry) => <li key={entry.id}><button type="button" onClick={() => onOpen(entry.fileId)}>{entry.text}</button></li>)}
            </ul>
          </>}
        </div>
      </aside>}
    </div>
  );
}
