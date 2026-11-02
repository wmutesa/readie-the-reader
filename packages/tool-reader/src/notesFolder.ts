// Saves every document's notes into one combined file per format, in a folder the user chose.
// Desktop app only: a browser cannot write into a folder, so there the feature is not offered.
// The file is updated a moment after each change (notes typed, marks made or removed, documents removed).
import { useCallback, useEffect, useState } from "react";
import type { Database, ReadieSchema } from "@readie/storage";
import { isDesktop, joinPath, writeFile } from "@readie/desktop";
import { combinedNotesDocx, combinedNotesPdf, type NotesInput } from "./notesDoc";
import { readPref, writePref } from "./prefs";

export type NotesFormat = "pdf" | "docx";
export interface NotesFolderSettings {
  path: string;
  formats: NotesFormat[];
}

/** The notes files are named after the app, one per format. */
export const NOTES_FILE_BASE = "Readie notes";
/** Wait this long after the last change before writing, so typing does not rewrite the file each key. */
export const SAVE_DELAY_MS = 2000;
const KEY = "notes-folder";

const isFormat = (v: unknown): v is NotesFormat => v === "pdf" || v === "docx";
const isSettings = (v: unknown): v is NotesFolderSettings =>
  typeof v === "object" && v !== null && typeof (v as NotesFolderSettings).path === "string" && Array.isArray((v as NotesFolderSettings).formats) && (v as NotesFolderSettings).formats.every(isFormat);

export const readNotesFolder = (): NotesFolderSettings | null => readPref<NotesFolderSettings | null>(KEY, null, (v): v is NotesFolderSettings | null => v === null || isSettings(v));
export const writeNotesFolder = (settings: NotesFolderSettings | null) => writePref(KEY, settings);

/** The file names written for the chosen formats (for the dialog and the tests). */
export const notesFileNames = (formats: readonly NotesFormat[]): string[] => formats.map((f) => `${NOTES_FILE_BASE}.${f}`);

// Anything that changes the notes file calls notesChanged(); the folder listens and writes a moment later.
const listeners = new Set<() => void>();
export function notesChanged(): void {
  for (const listen of listeners) listen();
}
export function onNotesChanged(listen: () => void): () => void {
  listeners.add(listen);
  return () => listeners.delete(listen);
}

/** Every document's notes, summaries and marks, in the order the documents were added. */
export async function gatherNotes(db: Database<ReadieSchema>, dark: boolean): Promise<NotesInput[]> {
  const files = [...(await db.collection("readerFiles").list())].sort((a, b) => a.addedAt - b.addedAt);
  const inputs: NotesInput[] = [];
  for (const file of files) {
    const notebook = (await db.collection("notebooks").get(file.id))?.text ?? "";
    const highlights = await db.collection("highlights").where("fileId", file.id);
    const summaries = await db.collection("summaries").where("fileId", file.id);
    inputs.push({ fileName: file.name, notebook, highlights, summaries, dark });
  }
  return inputs;
}

/** Writes the combined notes into the folder, one file per chosen format. Returns the paths written. */
export async function saveNotesToFolder(db: Database<ReadieSchema>, settings: NotesFolderSettings, dark: boolean): Promise<string[]> {
  const inputs = await gatherNotes(db, dark);
  const written: string[] = [];
  for (const format of settings.formats) {
    const bytes =
      format === "pdf"
        ? new Uint8Array(await combinedNotesPdf(inputs, dark))
        : new Uint8Array(await (await combinedNotesDocx(inputs, dark)).arrayBuffer());
    const path = joinPath(settings.path, `${NOTES_FILE_BASE}.${format}`);
    await writeFile(path, bytes);
    written.push(path);
  }
  return written;
}

/** Keeps the chosen folder up to date; returns the settings, the last status line and an update function. */
export function useNotesFolder(db: Database<ReadieSchema>, dark: boolean) {
  const [settings, setSettings] = useState<NotesFolderSettings | null>(() => (isDesktop() ? readNotesFolder() : null));
  const [status, setStatus] = useState<string | null>(null);

  const report = (error: unknown) => setStatus(`Could not save notes to the folder: ${error instanceof Error ? error.message : String(error)}`);

  useEffect(() => {
    if (!settings || !isDesktop()) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running = false;
    let again = false;
    const run = async (): Promise<void> => {
      if (running) {
        again = true; // a change arrived while writing: write once more afterwards
        return;
      }
      running = true;
      try {
        await saveNotesToFolder(db, settings, dark);
        setStatus(`Notes saved to ${settings.path}`);
      } catch (error) {
        report(error);
      } finally {
        running = false;
        if (again) {
          again = false;
          void run();
        }
      }
    };
    const off = onNotesChanged(() => {
      clearTimeout(timer);
      timer = setTimeout(() => void run(), SAVE_DELAY_MS);
    });
    return () => {
      off();
      clearTimeout(timer);
    };
  }, [db, settings, dark]);

  const update = useCallback(
    async (next: NotesFolderSettings | null) => {
      writeNotesFolder(next);
      setSettings(next);
      if (!next) return setStatus("Notes are no longer saved to a folder.");
      try {
        await saveNotesToFolder(db, next, dark);
        setStatus(`Notes saved to ${next.path}`);
      } catch (error) {
        report(error);
      }
    },
    [db, dark],
  );

  return { settings, status, update };
}
