import { useState } from "react";
import type { Database, PrimeSchema } from "@prime/storage";
import { LibraryMenu } from "./LibraryMenu";
import { readPref, writePref } from "./prefs";
import { Tour } from "./Tour";
import { useDocument } from "./useDocument";
import { Viewer } from "./Viewer";
import "./reader.css";

export interface ReaderViewProps {
  db: Database<PrimeSchema>;
}

/** The whole Reader: your saved PDFs, and the one that is open. */
export function ReaderView({ db }: ReaderViewProps) {
  const library = useDocument(db);
  // New here? The tour starts by itself once; it can be replayed from the ⋯ menu.
  const [tourOpen, setTourOpen] = useState(() => !readPref("tour-done", false, (v): v is boolean => typeof v === "boolean"));

  async function openSample() {
    const response = await fetch("/sample/welcome.pdf");
    if (!response.ok) return;
    const blob = await response.blob();
    await library.importFile(new File([blob], "Damped pendulum (sample paper).pdf", { type: "application/pdf" }));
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
      onTour={() => setTourOpen(true)}
      onDismissError={() => library.setError(null)}
      onSample={() => void openSample()}
      onImport={(file) => void library.importFile(file)}
      onOpenLink={(url) => void library.importUrl(url)}
      onRemove={(id) => void library.removeFile(id)}
      onRememberPage={library.rememberPage}
      library={
        <LibraryMenu
          files={library.files}
          activeId={library.active?.id ?? null}
          activeName={library.active?.name ?? ""}
          onOpen={(id) => void library.open(id)}
          onImport={(file) => void library.importFile(file)}
          onOpenLink={(url) => void library.importUrl(url)}
          onDownload={(id) => void downloadFile(id)}
          onRemove={(id) => void library.removeFile(id)}
        />
      }
    />
    <Tour
      open={tourOpen}
      hasDocument={library.active !== null}
      onSample={() => void openSample()}
      onClose={() => {
        setTourOpen(false);
        writePref("tour-done", true);
      }}
    />
    </>
  );
}
