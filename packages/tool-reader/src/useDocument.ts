import { useCallback, useEffect, useRef, useState } from "react";
import { openPdf, type PdfDocument, type PdfInfo } from "@readie/pdf";
import type { Database, ReadieSchema } from "@readie/storage";
import type { Converted } from "./convert";
import type { LoadedPage } from "./types";
import { notesChanged } from "./notesFolder";
import { guardWrite, storageMessage } from "./storageFull";
import { importPdfMarks } from "./importMarks";

export interface FileInfo {
  id: string;
  name: string;
  addedAt: number;
  /** What it was opened from (PDF, Word, web page…), for its icon in the list. */
  sourceType?: string;
  pageCount?: number;
}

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
  const pageTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const open = useCallback(
    async (id: string) => {
      const mine = ++requestRef.current;
      setLoading(true);
      setError(null);
      let opened: PdfDocument | null = null;
      try {
        const record = await db.collection("readerFiles").get(id);
        if (!record) throw new Error("That file is no longer saved.");
        opened = await openPdf(record.data);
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
        const pages: LoadedPage[] = await read(1, Math.min(FIRST_PAGES, total));
        if (mine !== requestRef.current) throw new Error("superseded");
        const info: DocumentInfo = {
          ...(await doc.getInfo().catch(() => ({}))),
          fileSize: record.data.byteLength,
          addedAt: record.addedAt,
          sourceType: record.sourceType ?? "pdf",
          sourceUrl: record.sourceUrl,
        };
        const previous = docRef.current;
        docRef.current = doc;
        void previous?.destroy();
        setActive({ id, name: record.name, lastPage: record.lastPage, pages: [...pages], pageCount: total, complete: pages.length === total, info });
        opened = null;
        if (mine === requestRef.current) setLoading(false);
        // Marks the PDF carries inside itself become Readie marks, once, in the background (the document is
        // already on screen). A problem here must not stop anything.
        void importPdfMarks(db, id, doc, () => requestRef.current === mine)
          .then((changed) => {
            if (changed && requestRef.current === mine) {
              setActive((prev) => (prev && prev.id === id ? { ...prev, marksVersion: (prev.marksVersion ?? 0) + 1 } : prev));
            }
          })
          .catch(() => undefined);
        for (let from = pages.length + 1; from <= total; from += PAGE_BATCH) {
          // Let the page breathe between steps, so scrolling and drawing stay smooth.
          await new Promise((resolve) => setTimeout(resolve, 0));
          const more = await read(from, Math.min(from + PAGE_BATCH - 1, total));
          if (mine !== requestRef.current) return;
          pages.push(...more);
          const snapshot = [...pages];
          setActive((prev) => (prev && prev.id === id ? { ...prev, pages: snapshot, complete: snapshot.length === total } : prev));
        }
      } catch (e) {
        if (mine === requestRef.current) setError(storageMessage(e, messageOf(e)));
      } finally {
        void opened?.destroy();
        if (mine === requestRef.current) setLoading(false);
      }
    },
    [db],
  );

  // Start with the most recently added PDF.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const records = await db.collection("readerFiles").list();
      const infos = records
        .map(({ id, name, addedAt, sourceType, pageCount }) => ({ id, name, addedAt, sourceType, pageCount }))
        .sort((a, b) => b.addedAt - a.addedAt);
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
    };
  }, [db, open]);

  /** Saves a converted document (always a PDF by now) and opens it. */
  const save = useCallback(
    async (converted: Converted) => {
      // Read it once first, so a file that is not a readable PDF is never saved.
      let pageCount: number;
      try {
        const probe = await openPdf(converted.data);
        pageCount = probe.numPages;
        await probe.destroy();
      } catch {
        throw new Error(`“${converted.name}” could not be read as a PDF.`);
      }
      // Ask the browser to keep this site's data even when the disk gets full (no prompt in most browsers).
      void navigator.storage?.persist?.().catch(() => false);
      const id = crypto.randomUUID();
      const addedAt = Date.now();
      const saved = await guardWrite(() =>
        db.collection("readerFiles").put({
          id, name: converted.name, data: converted.data, pageCount, lastPage: 1, addedAt,
          sourceType: converted.sourceType, sourceUrl: converted.sourceUrl,
        }),
      );
      // A full disk: the file is not kept, so the open fails with the storage message.
      if (!saved) throw Object.assign(new Error("storage full"), { name: "QuotaExceededError" });
      setFiles((prev) => [{ id, name: converted.name, addedAt, sourceType: converted.sourceType, pageCount }, ...prev]);
      await open(id);
    },
    [db, open],
  );

  const importFile = useCallback(
    async (file: File) => {
      setError(null);
      setBusy(`Opening “${file.name}”…`);
      try {
        const { convertFile } = await import("./convert"); // the converter loads only when a file is opened
        await save(await convertFile(file));
      } catch (e) {
        setError(storageMessage(e, messageOf(e)));
      } finally {
        setBusy(null);
      }
    },
    [save],
  );

  /** Opens a web link (a page, a PDF, a Word file or text on the web). */
  const importUrl = useCallback(
    async (url: string) => {
      setError(null);
      setBusy("Opening link…");
      try {
        const { convertUrl } = await import("./convert");
        await save(await convertUrl(url));
      } catch (e) {
        setError(storageMessage(e, messageOf(e)));
      } finally {
        setBusy(null);
      }
    },
    [save],
  );

  const removeFile = useCallback(
    async (id: string) => {
      for (const store of ["highlights", "readerNotes", "summaries", "drawings", "notebooks"] as const) {
        const collection = db.collection(store);
        for (const record of await collection.where("fileId", id)) await collection.delete(record.id);
      }
      await db.collection("readerFiles").delete(id);
      notesChanged();
      const remaining = files.filter((f) => f.id !== id);
      setFiles(remaining);
      if (active?.id === id) {
        const next = remaining[0];
        if (next) await open(next.id);
        else {
          requestRef.current++;
          void docRef.current?.destroy();
          docRef.current = null;
          setActive(null);
        }
      }
    },
    [db, files, active, open],
  );

  /** Remembers the page the reader is on (saved shortly after they stop scrolling). */
  const rememberPage = useCallback(
    (page: number) => {
      const id = active?.id;
      if (!id) return;
      clearTimeout(pageTimer.current);
      pageTimer.current = setTimeout(() => {
        void db
          .collection("readerFiles")
          .get(id)
          .then((record) => (record ? guardWrite(() => db.collection("readerFiles").put({ ...record, lastPage: page })) : undefined));
      }, 500);
    },
    [db, active?.id],
  );

  useEffect(() => () => clearTimeout(pageTimer.current), []);

  return { files, active, loading, error, busy, setError, open, importFile, importUrl, removeFile, rememberPage };
}
