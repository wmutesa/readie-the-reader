import type { Database, PrimeSchema } from "@prime/storage";
import { LibraryMenu } from "./LibraryMenu";
import { useDocument } from "./useDocument";
import { Viewer } from "./Viewer";
import "./reader.css";

export interface ReaderViewProps {
  db: Database<PrimeSchema>;
}

/** The whole Reader: your saved PDFs, and the one that is open. */
export function ReaderView({ db }: ReaderViewProps) {
  const library = useDocument(db);
  return (
    // A new key for each file gives it fresh find, selection and sidebar state.
    <Viewer
      key={library.active?.id ?? "none"}
      db={db}
      active={library.active}
      loading={library.loading}
      error={library.error}
      busy={library.busy}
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
        />
      }
    />
  );
}
