import { useCallback, useEffect, useRef, useState } from "react";
import { openPdf, type PdfDocument, type PdfInfo } from "@readie/pdf";
import { deleteLibraryFile, putLibraryFile, restoreLibrary, updateLastPage, type Database, type LibraryFileInfo, type ReadieSchema } from "@readie/storage";
import type { Converted } from "./convert";
import type { LoadedPage } from "./types";
import { notesChanged } from "./notesFolder";
import { guardWrite, storageMessage } from "./storageFull";
import { importPdfMarks } from "./importMarks";
import { webAddress } from "./webSource";

export type FileInfo = LibraryFileInfo;

/** What the Info panel shows about the open PDF. */
export interface DocumentInfo extends PdfInfo {
  fileSize: number;
  addedAt: number;
  sourceType: NonNullable<import("@readie/storage").ReaderFileRecord["sourceType"]>;
  sourceUrl?: string;
}

export interface ActiveFile {
  id: string;
  name: string;
  lastPage: number;
  /** The pages read so far, in order (a long document keeps filling in after it opens). */
  pages: LoadedPage[];
  /** How many pages the document has. */
  pageCount: number;
  /** True once every page has been read (search and downloads cover the whole document then). */
  complete: boolean;
  /** Goes up when marks inside the PDF were imported after it opened, so the marks are read again. */
  marksVersion?: number;
  info: DocumentInfo;
}

/** Pages read before the document is shown: enough to fill the screen. */
const FIRST_PAGES = 6;
/** Pages read per step after that, in the background. */
const PAGE_BATCH = 48;

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The reader's library: the saved PDFs, the one that is open, and the actions on them. */
export function useDocument(db: Database<ReadieSchema>) {
  const [files, setFiles] = useState<FileInfo[]>([]);
  const [active, setActive] = useState<ActiveFile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const docRef = useRef<PdfDocument | null>(null);
  // Only the most recent open request may show its result.
  const requestRef = useRef(0);
  const activeId = useRef<string | null>(null);
  const opening = useRef<{ id: string; controller: AbortController } | null>(null);
  const pageTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const open = useCallback(
    async (id: string, prepared?: PdfDocument) => {
      const mine = ++requestRef.current;
      opening.current?.controller.abort();
      const controller = new AbortController();
      opening.current = { id, controller };
      setLoading(true);
      setError(null);
      let opened: PdfDocument | null = prepared ?? null;
      try {
        const record = await db.collection("readerFiles").get(id);
        if (!record) throw new Error("That file is no longer saved.");
        if (mine !== requestRef.current) return;
        opened ??= await openPdf(record.data, controller.signal);
        if (mine !== requestRef.current) return;
        // The first pages are read straight away and the document is shown; the rest are read in the
        // background in parallel batches (PDF.js answers many requests at once), filling in as they come.
        const doc = opened;
        const total = doc.numPages;
        const read = (from: number, to: number) =>
          Promise.all(
            Array.from({ length: to - from + 1 }, async (_, i) => {
              const page = await doc.getPage(from + i);
              return { page, text: await page.getText() } as LoadedPage;
            }),
          );
        const phone = window.matchMedia?.("(max-width: 560px)").matches === true;
        const batchSize = phone ? 4 : PAGE_BATCH;
        const pages: LoadedPage[] = await read(1, Math.min(phone ? 1 : FIRST_PAGES, total));
        if (mine !== requestRef.current) return;
        const info: DocumentInfo = {
          ...(await doc.getInfo().catch(() => ({}))),
          fileSize: record.data.byteLength,
          addedAt: record.addedAt,
          sourceType: record.sourceType ?? "pdf",
          sourceUrl: record.sourceUrl,
        };
        if (mine !== requestRef.current) return;
        const previous = docRef.current;
        docRef.current = doc;
        activeId.current = id;
        void previous?.destroy().catch(() => undefined);
        setActive({ id, name: record.name, lastPage: record.lastPage, pages: [...pages], pageCount: total, complete: pages.length === total, info });
        opened = null;
        if (mine === requestRef.current) setLoading(false);
        // Marks the PDF carries inside itself become Readie marks, once, in the background (the document is
        // already on screen). A problem here must not stop anything.
        void importPdfMarks(db, id, doc, () => docRef.current === doc)
          .then((changed) => {
            if (changed && docRef.current === doc) {
              setActive((prev) => (prev && prev.id === id ? { ...prev, marksVersion: (prev.marksVersion ?? 0) + 1 } : prev));
            }
          })
          .catch(() => undefined);
        for (let from = pages.length + 1; from <= total; from += batchSize) {
          // Let the page breathe between steps, so scrolling and drawing stay smooth.
          await new Promise((resolve) => setTimeout(resolve, 0));
          if (docRef.current !== doc) return;
          const more = await read(from, Math.min(from + batchSize - 1, total));
          if (docRef.current !== doc) return;
          pages.push(...more);
          const snapshot = [...pages];
          setActive((prev) => (prev && prev.id === id ? { ...prev, pages: snapshot, complete: snapshot.length === total } : prev));
        }
      } catch (e) {
        if (mine === requestRef.current) setError(storageMessage(e, messageOf(e)));
      } finally {
        void opened?.destroy().catch(() => undefined);
        if (mine === requestRef.current) {
          opening.current = null;
          setLoading(false);
        }
      }
    },
    [db],
  );

  // Start with the most recently added PDF.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const infos = (await db.collection("fileInfo").list()).sort((a, b) => b.addedAt - a.addedAt);
      if (cancelled) return;
      setFiles(infos);
      const latest = infos[0];
      if (latest) await open(latest.id);
      else setLoading(false);
    })().catch((e: unknown) => {
      if (!cancelled) {
        setError(storageMessage(e, messageOf(e)));
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
      // Invalidate whichever request is active when this reader unmounts.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      requestRef.current++;
      opening.current?.controller.abort();
      opening.current = null;
      void docRef.current?.destroy().catch(() => undefined);
      docRef.current = null;
      activeId.current = null;
    };
  }, [db, open]);

  /** Saves a converted document (always a PDF by now) and opens it. */
  const save = useCallback(
    async (converted: Converted, requestedUrl?: string) => {
      let doc: PdfDocument;
      try {
        doc = await openPdf(converted.data);
      } catch (error) {
        if (error instanceof Error && error.name === "InvalidPDFException") {
          throw new Error(`“${converted.name}” could not be read as a PDF.`, { cause: error });
        }
        throw new Error(`Readie couldn’t start reading “${converted.name}”. ${messageOf(error)}`, { cause: error });
      }
      try {
        // A browser may decline the persistence request. The library write determines whether the document was saved.
        void Promise.resolve().then(() => navigator.storage?.persist?.()).catch(() => undefined);
        const id = crypto.randomUUID();
        const addedAt = Date.now();
        const pageCount = doc.numPages;
        const saved = await guardWrite(() =>
          putLibraryFile(db, {
            id, name: converted.name, data: converted.data, pageCount, lastPage: 1, addedAt,
            sourceType: converted.sourceType, sourceUrl: converted.sourceUrl, requestedUrl,
          }),
        );
        if (!saved) throw Object.assign(new Error("storage full"), { name: "QuotaExceededError" });
        setFiles((prev) => [{ id, name: converted.name, addedAt, sourceType: converted.sourceType, pageCount }, ...prev]);
        return { id, doc };
      } catch (error) {
        void doc.destroy().catch(() => undefined);
        throw error;
      }
    },
    [db],
  );

  const importFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      setError(null);
      const failures: string[] = [];
      let last: Awaited<ReturnType<typeof save>> | undefined;
      try {
        const { convertFile } = await import("./convert");
        for (const [index, file] of files.entries()) {
          setBusy(files.length === 1 ? `Opening “${file.name}”…` : `Importing ${index + 1} of ${files.length}: ${file.name}`);
          try {
            const next = await save(await convertFile(file));
            void last?.doc.destroy().catch(() => undefined);
            last = next;
          } catch (error) {
            const message = storageMessage(error, messageOf(error));
            failures.push(files.length === 1 ? message : `${file.name}: ${message}`);
          }
        }
        if (last) await open(last.id, last.doc);
        if (failures.length) setError(failures.join("\n"));
      } catch (e) {
        setError(storageMessage(e, messageOf(e)));
      } finally {
        setBusy(null);
      }
    },
    [open, save],
  );

  /** Opens a web link (a page, a PDF, a Word file or text on the web). */
  const importUrl = useCallback(
    async (url: string, reuseSavedCopy = false) => {
      setError(null);
      setBusy("Opening link…");
      try {
        const { convertUrl, normalizeUrl } = await import("./convert");
        const requestedUrl = webAddress(normalizeUrl(url));
        if (!requestedUrl) throw new Error("Use a web link without a username or password.");
        if (reuseSavedCopy) {
          const files = db.collection("fileInfo");
          const matches = (await Promise.all([
            files.where("sourceUrl", requestedUrl),
            files.where("requestedUrl", requestedUrl),
          ])).flat().sort((a, b) => b.addedAt - a.addedAt);
          if (matches[0]) {
            await open(matches[0].id);
            return;
          }
        }
        const { id, doc } = await save(await convertUrl(requestedUrl), requestedUrl);
        await open(id, doc);
      } catch (e) {
        setError(storageMessage(e, messageOf(e)));
      } finally {
        setBusy(null);
      }
    },
    [db, open, save],
  );

  const removeFile = useCallback(
    async (id: string) => {
      try {
        await deleteLibraryFile(db, id);
        notesChanged();
        const remaining = (await db.collection("fileInfo").list()).sort((a, b) => b.addedAt - a.addedAt);
        setFiles(remaining);
        if (opening.current?.id === id) {
          requestRef.current++;
          opening.current.controller.abort();
          opening.current = null;
          setLoading(false);
        }
        if (activeId.current === id) {
          void docRef.current?.destroy().catch(() => undefined);
          docRef.current = null;
          activeId.current = null;
          setActive(null);
          if (!opening.current && remaining[0]) await open(remaining[0].id);
        }
      } catch (e) {
        setError(storageMessage(e, "Could not delete this document."));
      }
    },
    [db, open],
  );

  /** Remembers the page the reader is on (saved shortly after they stop scrolling). */
  const rememberPage = useCallback(
    (page: number) => {
      const id = active?.id;
      if (!id) return;
      clearTimeout(pageTimer.current);
      pageTimer.current = setTimeout(() => {
        void guardWrite(() => updateLastPage(db, id, page))
          .catch((e: unknown) => setError(storageMessage(e, "Could not save your reading position.")));
      }, 500);
    },
    [db, active?.id],
  );

  useEffect(() => () => clearTimeout(pageTimer.current), []);

  async function downloadBackup(flush: () => Promise<boolean>) {
    setError(null);
    setBusy("Preparing library ZIP…");
    try {
      if (!(await flush())) throw new Error("Your latest notes could not be saved. Free space and try again.");
      const { portableLibrary } = await import("./portableLibrary");
      const bytes = await portableLibrary(db);
      const name = `Readie-Library-${new Date().toISOString().replace(/[:.]/g, "-")}.zip`;
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/zip" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setError(storageMessage(error, "Could not export the library ZIP."));
    } finally {
      setBusy(null);
    }
  }

  async function importBackup(file: File) {
    setError(null);
    setBusy("Restoring library backup…");
    try {
      const signature = new Uint8Array(await file.slice(0, 2).arrayBuffer());
      const backup = signature[0] === 0x50 && signature[1] === 0x4b
        ? await (await import("./portableLibrary")).backupFromZip(file)
        : file;
      const saved = await guardWrite(() => restoreLibrary(db, backup));
      if (!saved) throw Object.assign(new Error("storage full"), { name: "QuotaExceededError" });
      void navigator.storage?.persist?.().catch(() => false);
      const restored = (await db.collection("fileInfo").list()).sort((a, b) => b.addedAt - a.addedAt);
      setFiles(restored);
      notesChanged();
      if (restored[0]) await open(restored[0].id);
    } catch (e) {
      setError(storageMessage(e, "Could not restore the library backup."));
    } finally {
      setBusy(null);
    }
  }

  return { files, active, loading, error, busy, setError, open, importFiles, importUrl, removeFile, rememberPage, downloadBackup, importBackup };
}
