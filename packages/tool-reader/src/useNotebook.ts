import { useCallback, useEffect, useRef, useState } from "react";
import type { Database, ReadieSchema } from "@readie/storage";
import { legacyNotesToText } from "./notesDoc";
import { notesChanged } from "./notesFolder";
import { guardWrite } from "./storageFull";

export interface Notebook {
  text: string;
  /** False until the saved notes of the open file have been read. */
  ready: boolean;
  saving: boolean;
  setText(text: string): void;
  flush(): Promise<boolean>;
}

const SAVE_DELAY = 400;

/**
 * The notes document of one file. Saves a moment after typing stops, and on close. The first time a
 * file is opened, older card notes are moved into it as text (and then removed as cards).
 */
export function useNotebook(db: Database<ReadieSchema>, fileId: string | null): Notebook {
  const [state, setState] = useState<{ fileId: string; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const pending = useRef<{ fileId: string; text: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const p = pending.current;
    pending.current = null;
    if (!p) return true;
    const saved = await guardWrite(() => db.transaction("rw", ["fileInfo", "notebooks"], async () => {
      if (await db.collection("fileInfo").get(p.fileId)) {
        await db.collection("notebooks").put({ id: p.fileId, fileId: p.fileId, text: p.text, updatedAt: Date.now() });
      }
    }));
    if (!saved && !pending.current) pending.current = p;
    if (saved) notesChanged();
    if (!pending.current) setSaving(false);
    return saved;
  }, [db]);

  useEffect(() => {
    if (!fileId) return;
    let cancelled = false;
    void (async () => {
      let text = "";
      await guardWrite(() => db.transaction("rw", ["fileInfo", "notebooks", "readerNotes"], async () => {
        if (!(await db.collection("fileInfo").get(fileId))) return;
        const notebooks = db.collection("notebooks");
        const saved = await notebooks.get(fileId);
        text = saved?.text ?? "";
        if (saved) return;
        const notes = db.collection("readerNotes");
        const old = await notes.where("fileId", fileId);
        if (old.length === 0) return;
        text = legacyNotesToText(old);
        await notebooks.put({ id: fileId, fileId, text, updatedAt: Date.now() });
        for (const note of old) await notes.delete(note.id);
      }));
      if (!cancelled) setState({ fileId, text });
    })();
    return () => {
      cancelled = true;
      void flush();
    };
  }, [db, fileId, flush]);

  const setText = useCallback(
    (text: string) => {
      if (!fileId) return;
      setState({ fileId, text });
      pending.current = { fileId, text };
      setSaving(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_DELAY);
    },
    [fileId, flush],
  );

  const current = state && state.fileId === fileId ? state : null;
  return { text: current?.text ?? "", ready: current !== null, saving, setText, flush };
}
