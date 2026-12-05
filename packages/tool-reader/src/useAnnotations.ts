import { useCallback, useEffect, useRef, useState } from "react";
import { notesChanged } from "./notesFolder";
import type { Database, DrawingRecord, HighlightRecord, NoteRecord, ReadieSchema, SummaryRecord } from "@readie/storage";
import { guardWrite } from "./storageFull";

export interface Annotations {
  highlights: HighlightRecord[];
  notes: NoteRecord[];
  summaries: SummaryRecord[];
  drawings: DrawingRecord[];
  /** False until the saved data of the open file has been read. */
  ready: boolean;
  addHighlights(records: HighlightRecord[]): Promise<void>;
  removeHighlight(id: string): Promise<void>;
  recolorHighlight(id: string, color: HighlightRecord["color"]): Promise<void>;
  restyleHighlight(id: string, style: NonNullable<HighlightRecord["style"]>): Promise<void>;
  addNote(record: NoteRecord): Promise<void>;
  editNote(id: string, text: string): Promise<void>;
  removeNote(id: string): Promise<void>;
  setResolved(id: string, resolved: boolean): Promise<void>;
  addReply(noteId: string, text: string): Promise<void>;
  saveSummary(record: SummaryRecord): Promise<void>;
  addDrawing(record: DrawingRecord): Promise<void>;
  removeDrawing(id: string): Promise<void>;
  /** Swaps a stroke for what is left of it after erasing (zero or more pieces). */
  replaceDrawing(id: string, pieces: DrawingRecord[]): Promise<void>;
  /** Changes any fields of a mark (color, style, tone). */
  updateHighlight(id: string, patch: Partial<HighlightRecord>): Promise<void>;
  /** Removes several marks and strokes at once (Clear page, Clear all). Notes are never touched. */
  removeMany(ids: { highlights: string[]; drawings: string[] }): Promise<void>;
}

/** The saved data of one file. `fileId` says which file it belongs to. */
interface Loaded {
  fileId: string;
  highlights: HighlightRecord[];
  notes: NoteRecord[];
  summaries: SummaryRecord[];
  drawings: DrawingRecord[];
}

const NONE: Pick<Loaded, "highlights" | "notes" | "summaries" | "drawings"> = { highlights: [], notes: [], summaries: [], drawings: [] };

/** Everything the reader marked or wrote in one PDF, kept in step with the database. */
/** `reloadKey` changes when marks are added from outside (the import of a PDF\'s own markup), so they load again. */
export function useAnnotations(db: Database<ReadieSchema>, fileId: string | null, reloadKey = 0): Annotations {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // The latest notes. Every change starts from this copy and updates it at once, so two quick
  // changes to the same note (a reply, then Resolve) never overwrite each other.
  const notesRef = useRef<NoteRecord[]>([]);

  useEffect(() => {
    notesRef.current = [];
    if (!fileId) return;
    let cancelled = false;
    void Promise.all([
      db.collection("highlights").where("fileId", fileId),
      db.collection("readerNotes").where("fileId", fileId),
      db.collection("summaries").where("fileId", fileId),
      db.collection("drawings").where("fileId", fileId),
    ]).then(([highlights, notes, summaries, drawings]) => {
      if (cancelled) return;
      notesRef.current = notes;
      setLoaded({ fileId, highlights, notes, summaries, drawings });
    });
    return () => {
      cancelled = true;
    };
  }, [db, fileId, reloadKey]);

  // Data belongs to a file; while another file's data is still on screen it counts as not ready.
  const current = loaded && loaded.fileId === fileId ? loaded : null;
  const data = current ?? NONE;

  const change = useCallback(
    (apply: (data: Loaded) => Loaded) =>
      setLoaded((prev) => (prev && prev.fileId === fileId ? apply(prev) : prev)),
    [fileId],
  );

  const updateNotes = useCallback(
    (apply: (notes: NoteRecord[]) => NoteRecord[]) => {
      const next = apply(notesRef.current);
      notesRef.current = next;
      change((prev) => ({ ...prev, notes: next }));
    },
    [change],
  );

  const addHighlights = useCallback(
    async (records: HighlightRecord[]) => {
      for (const record of records) await guardWrite(() => db.collection("highlights").put(record));
      notesChanged();
      change((prev) => ({ ...prev, highlights: [...prev.highlights, ...records] }));
    },
    [db, change],
  );

  const removeHighlight = useCallback(
    async (id: string) => {
      await db.collection("highlights").delete(id);
      notesChanged();
      change((prev) => ({ ...prev, highlights: prev.highlights.filter((h) => h.id !== id) }));
    },
    [db, change],
  );

  const changeHighlight = useCallback(
    async (id: string, patch: Partial<HighlightRecord>) => {
      const existing = (loaded && loaded.fileId === fileId ? loaded.highlights : []).find((h) => h.id === id);
      if (!existing) return;
      const next = { ...existing, ...patch };
      await guardWrite(() => db.collection("highlights").put(next));
      notesChanged();
      change((prev) => ({ ...prev, highlights: prev.highlights.map((h) => (h.id === id ? next : h)) }));
    },
    [db, change, loaded, fileId],
  );
  const recolorHighlight = useCallback((id: string, color: HighlightRecord["color"]) => changeHighlight(id, { color }), [changeHighlight]);
  const restyleHighlight = useCallback(
    (id: string, style: NonNullable<HighlightRecord["style"]>) => changeHighlight(id, { style }),
    [changeHighlight],
  );

  const addNote = useCallback(
    async (record: NoteRecord) => {
      updateNotes((prev) => [...prev, record]);
      await guardWrite(() => db.collection("readerNotes").put(record));
    },
    [db, updateNotes],
  );

  const changeNote = useCallback(
    async (id: string, apply: (note: NoteRecord) => NoteRecord) => {
      const existing = notesRef.current.find((n) => n.id === id);
      if (!existing) return;
      const next = apply(existing);
      updateNotes((prev) => prev.map((n) => (n.id === id ? next : n)));
      await guardWrite(() => db.collection("readerNotes").put(next));
    },
    [db, updateNotes],
  );

  const editNote = useCallback(
    (id: string, text: string) => changeNote(id, (n) => ({ ...n, text, updatedAt: Date.now() })),
    [changeNote],
  );

  const setResolved = useCallback(
    (id: string, resolved: boolean) => changeNote(id, (n) => ({ ...n, resolved, updatedAt: Date.now() })),
    [changeNote],
  );

  const addReply = useCallback(
    (noteId: string, text: string) =>
      changeNote(noteId, (n) => ({
        ...n,
        replies: [...n.replies, { id: crypto.randomUUID(), text, createdAt: Date.now() }],
        updatedAt: Date.now(),
      })),
    [changeNote],
  );

  const removeNote = useCallback(
    async (id: string) => {
      updateNotes((prev) => prev.filter((n) => n.id !== id));
      await db.collection("readerNotes").delete(id);
    },
    [db, updateNotes],
  );

  const saveSummary = useCallback(
    async (record: SummaryRecord) => {
      await guardWrite(() => db.collection("summaries").put(record));
      change((prev) => ({ ...prev, summaries: [...prev.summaries.filter((s) => s.id !== record.id), record] }));
    },
    [db, change],
  );

  const addDrawing = useCallback(
    async (record: DrawingRecord) => {
      change((prev) => ({ ...prev, drawings: [...prev.drawings, record] }));
      await guardWrite(() => db.collection("drawings").put(record));
    },
    [db, change],
  );

  const removeDrawing = useCallback(
    async (id: string) => {
      change((prev) => ({ ...prev, drawings: prev.drawings.filter((d) => d.id !== id) }));
      await db.collection("drawings").delete(id);
    },
    [db, change],
  );

  const replaceDrawing = useCallback(
    async (id: string, pieces: DrawingRecord[]) => {
      const saved = await guardWrite(() => db.transaction("rw", ["drawings"], async () => {
        const drawings = db.collection("drawings");
        if (!(await drawings.get(id))) return;
        await drawings.delete(id);
        for (const piece of pieces) await drawings.put(piece);
      }));
      if (saved) change((prev) => ({ ...prev, drawings: [...prev.drawings.filter((d) => d.id !== id), ...pieces] }));
    },
    [db, change],
  );

  const removeMany = useCallback(
    async ({ highlights: hs, drawings: ds }: { highlights: string[]; drawings: string[] }) => {
      const h = new Set(hs);
      const d = new Set(ds);
      await db.transaction("rw", ["highlights", "drawings"], async () => {
        for (const id of hs) await db.collection("highlights").delete(id);
        for (const id of ds) await db.collection("drawings").delete(id);
      });
      change((prev) => ({ ...prev, highlights: prev.highlights.filter((x) => !h.has(x.id)), drawings: prev.drawings.filter((x) => !d.has(x.id)) }));
      notesChanged();
    },
    [db, change],
  );

  return {
    highlights: data.highlights,
    drawings: data.drawings,
    notes: data.notes,
    summaries: data.summaries,
    ready: fileId === null || current !== null,
    addHighlights, removeHighlight, recolorHighlight, restyleHighlight, addNote, editNote, removeNote, setResolved, addReply, saveSummary, addDrawing, removeDrawing, replaceDrawing, removeMany,
    updateHighlight: changeHighlight,
  };
}
