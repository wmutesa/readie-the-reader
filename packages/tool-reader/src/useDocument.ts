import { useCallback, useEffect, useRef, useState } from "react";
import { openPdf, type PdfDocument, type PdfInfo } from "@prime/pdf";
import type { Database, PrimeSchema } from "@prime/storage";
import type { Converted } from "./convert";
import type { LoadedPage } from "./types";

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
  sourceType: NonNullable<import("@prime/storage").ReaderFileRecord["sourceType"]>;
  sourceUrl?: string;
}

export interface ActiveFile {
  id: string;
  name: string;
  lastPage: number;
  pages: LoadedPage[];
  info: DocumentInfo;
}

/** How many pages are read at once when a document opens. */
const PAGE_BATCH = 32;

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The reader's library: the saved PDFs, the one that is open, and the actions on them. */
export function useDocument(db: Database<PrimeSchema>) {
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
        // Pages are read in parallel batches: PDF.js answers many requests at once, so a long
        // document opens several times faster than reading pages one after another.
        const doc = opened;
        const pages: LoadedPage[] = new Array(doc.numPages);
        for (let start = 1; start <= doc.numPages; start += PAGE_BATCH) {
          const numbers = Array.from({ length: Math.min(PAGE_BATCH, doc.numPages - start + 1) }, (_, i) => start + i);
          await Promise.all(
            numbers.map(async (n) => {
              const page = await doc.getPage(n);
              pages[n - 1] = { page, text: await page.getText() };
            }),
          );
          if (mine !== requestRef.current) throw new Error("superseded");
        }
        const info: DocumentInfo = {
          ...(await opened.getInfo().catch(() => ({}))),
          fileSize: record.data.byteLength,
          addedAt: record.addedAt,
          sourceType: record.sourceType ?? "pdf",
          sourceUrl: record.sourceUrl,
        };
        const previous = docRef.current;
        docRef.current = opened;
        void previous?.destroy();
        setActive({ id, name: record.name, lastPage: record.lastPage, pages, info });
        opened = null;
      } catch (e) {
        if (mine === requestRef.current) setError(messageOf(e));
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
        setError(messageOf(e));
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
      await db.collection("readerFiles").put({
        id, name: converted.name, data: converted.data, pageCount, lastPage: 1, addedAt,
        sourceType: converted.sourceType, sourceUrl: converted.sourceUrl,
      });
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
        setError(messageOf(e));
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
        setError(messageOf(e));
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
          .then((record) => (record ? db.collection("readerFiles").put({ ...record, lastPage: page }) : undefined));
      }, 500);
    },
    [db, active?.id],
  );

  useEffect(() => () => clearTimeout(pageTimer.current), []);

  return { files, active, loading, error, busy, setError, open, importFile, importUrl, removeFile, rememberPage };
}
