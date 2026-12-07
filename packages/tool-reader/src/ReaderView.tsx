import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { isDesktop } from "@readie/desktop";
import type { Database, ReadieSchema, ResearchRecord } from "@readie/storage";
import { LibraryMenu } from "./LibraryMenu";
import { NotesFolderDialog } from "./NotesFolderDialog";
import { useNotesFolder } from "./notesFolder";
import { readPref, writePref } from "./prefs";
import { Tour, tourSteps } from "./Tour";
import { useDocument } from "./useDocument";
import { useTheme } from "./theme";
import { TabSourceDialog } from "./TabSourceDialog";
import { tabSource } from "./tabSource";
import { ReadingWorkspace, type WorkspaceSection } from "./ReadingWorkspace";
import type { ResearchRequest } from "./ResearchInspector";
import { updateResearch } from "./research";
import { WorkspaceHome } from "./WorkspaceHome";
import { WorkspaceHeader } from "./WorkspaceHeader";
import { Viewer } from "./Viewer";
import "./reader.css";
import "./workspace.css";
import "@fontsource/roboto/latin-400.css";
import "@fontsource/roboto/latin-500.css";
import "@fontsource/roboto/latin-600.css";

export interface ReaderViewProps {
  db: Database<ReadieSchema>;
  temporary?: boolean;
  webAccount?: ReactNode;
}

// The desktop app adds a step that asks where notes are saved; the web app's tour is unchanged.
const TOUR = tourSteps(isDesktop());
const PHONE_LAYOUT = "(max-width: 560px)";

function subscribeToPhoneLayout(notify: () => void) {
  const query = window.matchMedia?.(PHONE_LAYOUT);
  query?.addEventListener("change", notify);
  return () => query?.removeEventListener("change", notify);
}

function isPhoneLayout() {
  return !isDesktop() && window.matchMedia?.(PHONE_LAYOUT).matches === true;
}

/** The whole Reader: your saved PDFs, and the one that is open. */
export function ReaderView({ db, temporary = false, webAccount }: ReaderViewProps) {
  const library = useDocument(db);
  const [section, setSection] = useState<WorkspaceSection>("Reader");
  const [position, setPosition] = useState<{ id: string; lastPage: number }>();
  const [inspection, setInspection] = useState<ResearchRequest | null>(null);
  const [research, setResearch] = useState<ResearchRecord[]>([]);
  const [researchError, setResearchError] = useState(false);
  const [jump, setJump] = useState<{ id: string; page: number }>();
  useEffect(() => {
    if (!webAccount) return;
    let current = true;
    void db.collection("research").list().then(
      (rows) => { if (current) { setResearch(rows); setResearchError(false); } },
      () => { if (current) setResearchError(true); },
    );
    return () => { current = false; };
  }, [db, library.files, webAccount]);
  const openFromWorkspace = (id: string, page?: number) => {
    setJump(page === undefined ? undefined : { id, page });
    setSection("Reader");
    if (library.active?.id !== id) void library.open(id);
  };
  const phone = useSyncExternalStore(subscribeToPhoneLayout, isPhoneLayout);
  const fetchingSample = useRef(false);
  const [sampleBusy, setSampleBusy] = useState(false);
  const { theme, setTheme, dark } = useTheme();
  // The notes folder lives here, not in the document view, so the tour and the menu can both reach it.
  const notesFolder = useNotesFolder(db, dark);
  const [folderOpen, setFolderOpen] = useState(false);
  const [incoming, setIncoming] = useState(() => isDesktop() ? undefined : tabSource(window.location.hash));

  useEffect(() => {
    if (incoming && tabSource(window.location.hash) === incoming) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, [incoming]);
  // Touch users can open a document immediately and start the tour on demand.
  const [tourOpen, setTourOpen] = useState(() => {
    const touchWeb = !isDesktop() && window.matchMedia?.("(any-pointer: coarse)").matches === true;
    return !touchWeb && !isPhoneLayout() && !readPref("tour-done", false, (v): v is boolean => typeof v === "boolean");
  });

  function showTour() {
    setSection("Reader");
    setTourOpen(true);
  }

  async function openSample() {
    if (fetchingSample.current || library.busy) return;
    setSection("Reader");
    fetchingSample.current = true;
    setSampleBusy(true);
    library.setError(null);
    try {
      const response = await fetch("/sample/welcome.pdf");
      if (!response.ok) throw new Error("Sample download failed");
      const blob = await response.blob();
      await library.importFiles([new File([blob], "Damped pendulum (sample paper).pdf", { type: "application/pdf" })]);
    } catch {
      setTourOpen(false);
      library.setError("Readie couldn’t download the sample paper. Check your connection and try again.");
    } finally {
      fetchingSample.current = false;
      setSampleBusy(false);
    }
  }

  /** Saves a document's PDF (as it was opened in the reader) to the computer. */
  async function downloadFile(id: string) {
    const record = await db.collection("readerFiles").get(id);
    if (!record) return;
    const url = URL.createObjectURL(new Blob([record.data], { type: "application/pdf" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${record.name.replace(/\.[a-z0-9]{1,5}$/i, "") || "document"}.pdf`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const activeId = library.active?.id;
  const archivedIds = new Set(research.filter((record) => record.status === "Archived").map((record) => record.id));
  const availableFiles = library.files.filter((file) => !archivedIds.has(file.id));
  const workspaceHeader = webAccount && <WorkspaceHeader files={availableFiles} activeId={activeId} onOpen={openFromWorkspace} />;
  const sourceActions = {
    onImport: (files: File[]) => { setSection("Reader"); void library.importFiles(files); },
    onOpenLink: (url: string) => { setSection("Reader"); void library.importUrl(url); },
    onLearn: showTour,
    busy: sampleBusy || library.busy !== null || library.loading,
  };
  const home = webAccount && !phone && (
    <WorkspaceHome {...sourceActions} files={availableFiles} onOpen={openFromWorkspace} onSample={() => void openSample()} onLibrary={() => setSection("Library")}
      onRestore={!library.files.length ? (file) => { setSection("Reader"); void library.importBackup(file); } : undefined} />
  );

  return (
    <>
    <div className={webAccount ? `rd-workspace${dark ? " rd-workspace--dark" : ""}` : undefined} style={webAccount ? undefined : { height: "100%" }}>
    {webAccount && <ReadingWorkspace db={db} inspection={inspection} onInspect={setInspection} records={research} onRecords={setResearch} section={section} onSection={setSection} files={library.files} recent={library.active && position?.id === library.active.id ? position : library.active ?? undefined} onOpen={openFromWorkspace} account={webAccount} header={workspaceHeader} home={home} sourceActions={sourceActions} />}
    {researchError && <p className="rd-warn" role="alert">Research records couldn’t be loaded.</p>}
    <div className="rd-workspace-reader" hidden={section !== "Reader"}>
    {/* A new key for each file gives it fresh find, selection and sidebar state. */}
    <Viewer
      key={library.active?.id ?? "none"}
      db={db}
      workspace={!!webAccount}
      workspaceHeader={workspaceHeader}
      workspaceHome={home}
      onResearchEntry={webAccount && activeId ? async (entry) => {
        setResearch(await updateResearch(db, activeId, (current) => current, entry, "note"));
      } : undefined}
      onInspect={webAccount && activeId ? () => setInspection({ id: activeId }) : undefined}
      research={research.find((row) => row.id === library.active?.id)}
      jump={jump?.id === library.active?.id ? jump : undefined}
      onConnect={webAccount ? (pieces) => {
        if (library.active) setInspection({ id: library.active.id, capture: pieces });
      } : undefined}
      temporary={temporary}
      active={library.active}
      loading={library.loading}
      error={library.error}
      busy={library.busy ?? (sampleBusy ? "Downloading sample paper…" : null)}
      phone={phone}
      theme={theme}
      dark={dark}
      onTheme={setTheme}
      onNotesFolder={() => setFolderOpen(true)}
      onTour={() => setTourOpen(true)}
      onDismissError={() => library.setError(null)}
      onSample={() => void openSample()}
      onImport={(files) => void library.importFiles(files)}
      onOpenLink={(url) => void library.importUrl(url)}
      onRemove={(id) => void library.removeFile(id)}
      onRememberPage={(lastPage) => {
        library.rememberPage(lastPage);
        if (webAccount && library.active) {
          const id = library.active.id;
          setPosition((current) => current?.id === id && current.lastPage === lastPage ? current : { id, lastPage });
        }
      }}
      onBackup={(flush) => void library.downloadBackup(flush)}
      hasBackup={library.files.length > 0 && !library.busy && !library.loading}
      library={
        <LibraryMenu
          files={library.files}
          activeId={library.active?.id ?? null}
          activeName={library.active?.name ?? ""}
          onOpen={(id) => void library.open(id)}
          onImport={(files) => void library.importFiles(files)}
          onOpenLink={(url) => void library.importUrl(url)}
          onRestore={(file) => void library.importBackup(file)}
          busy={sampleBusy || library.busy !== null || library.loading}
          phone={phone}
          onDownload={(id) => void downloadFile(id)}
          onRemove={(id) => void library.removeFile(id)}
        />
      }
    />
    </div>
    </div>
    <Tour
      open={tourOpen}
      paused={!!inspection || folderOpen || !!incoming || section !== "Reader"}
      steps={TOUR}
      hasDocument={library.active !== null}
      onSample={() => void openSample()}
      onChooseFolder={() => setFolderOpen(true)}
      notesFolderPath={notesFolder.settings?.path ?? null}
      onClose={() => {
        setTourOpen(false);
        writePref("tour-done", true);
      }}
    />
    {incoming && (
      <TabSourceDialog
        source={incoming}
        busy={library.loading || library.busy !== null}
        onDismiss={() => setIncoming(undefined)}
        onOpen={() => {
          setIncoming(undefined);
          void library.importUrl(incoming, true);
        }}
      />
    )}
    {folderOpen && (
      <NotesFolderDialog
        settings={notesFolder.settings}
        status={notesFolder.status}
        onSave={(next) => {
          void notesFolder.update(next);
          if (next || !notesFolder.settings) setFolderOpen(false);
        }}
        onClose={() => setFolderOpen(false)}
      />
    )}
    </>
  );
}
