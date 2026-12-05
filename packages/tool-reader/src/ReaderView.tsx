import { useEffect, useState } from "react";
import { isDesktop } from "@readie/desktop";
import type { Database, ReadieSchema } from "@readie/storage";
import { LibraryMenu } from "./LibraryMenu";
import { NotesFolderDialog } from "./NotesFolderDialog";
import { useNotesFolder } from "./notesFolder";
import { readPref, writePref } from "./prefs";
import { Tour, tourSteps } from "./Tour";
import { useDocument } from "./useDocument";
import { useTheme } from "./theme";
import { TabSourceDialog } from "./TabSourceDialog";
import { tabSource } from "./tabSource";
import { Viewer } from "./Viewer";
import "./reader.css";

export interface ReaderViewProps {
  db: Database<ReadieSchema>;
}

// The desktop app adds a step that asks where notes are saved; the web app's tour is unchanged.
const TOUR = tourSteps(isDesktop());

/** The whole Reader: your saved PDFs, and the one that is open. */
export function ReaderView({ db }: ReaderViewProps) {
  const library = useDocument(db);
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
  // New here? The tour starts by itself once; it can be replayed from the ⋯ menu.
  const [tourOpen, setTourOpen] = useState(() => !readPref("tour-done", false, (v): v is boolean => typeof v === "boolean"));

  async function openSample() {
    const response = await fetch("/sample/welcome.pdf");
    if (!response.ok) return;
    const blob = await response.blob();
    await library.importFiles([new File([blob], "Damped pendulum (sample paper).pdf", { type: "application/pdf" })]);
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

  return (
    <>
    {/* A new key for each file gives it fresh find, selection and sidebar state. */}
    <Viewer
      key={library.active?.id ?? "none"}
      db={db}
      active={library.active}
      loading={library.loading}
      error={library.error}
      busy={library.busy}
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
      onRememberPage={library.rememberPage}
      library={(flush) =>
        <LibraryMenu
          files={library.files}
          activeId={library.active?.id ?? null}
          activeName={library.active?.name ?? ""}
          onOpen={(id) => void library.open(id)}
          onImport={(files) => void library.importFiles(files)}
          onOpenLink={(url) => void library.importUrl(url)}
          onPortableExport={() => void library.downloadPortableLibrary(flush)}
          onBackup={() => void library.downloadBackup(flush)}
          onRestore={(file) => void library.importBackup(file)}
          busy={library.busy !== null || library.loading}
          onDownload={(id) => void downloadFile(id)}
          onRemove={(id) => void library.removeFile(id)}
        />
      }
    />
    <Tour
      open={tourOpen}
      paused={folderOpen || !!incoming}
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
