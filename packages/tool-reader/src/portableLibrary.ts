import JSZip from "jszip";
import { exportLibrary, LIBRARY_STORES, type Database, type ReadieSchema } from "@readie/storage";
import { combinedNotesPdf, notesPlainText } from "./notesDoc";
import { gatherNotes } from "./notesFolder";

const SNAPSHOT_PATH = "Restore in Readie.readie-backup";

export async function backupFromZip(file: Blob): Promise<Blob> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const snapshot = zip.file(SNAPSHOT_PATH);
  if (!snapshot) throw new Error("This ZIP does not contain a Readie library backup.");
  return new Blob([await snapshot.async("arraybuffer")]);
}

export async function portableLibrary(db: Database<ReadieSchema>): Promise<Uint8Array<ArrayBuffer>> {
  const zip = new JSZip();
  const [snapshot, files, notes] = await db.transaction("r", LIBRARY_STORES, () => Promise.all([
    exportLibrary(db),
    db.collection("readerFiles").list(),
    gatherNotes(db, false),
  ]));
  files.sort((a, b) => a.addedAt - b.addedAt);
  for (const [index, file] of files.entries()) {
    // Remove filesystem delimiters and use an ordinal so copies with the same name stay separate.
    const title = file.name.replace(/\.[a-z0-9]{1,5}$/i, "").replace(/[^\p{L}\p{N} ._-]/gu, "_").slice(0, 70).trim();
    zip.file(`Documents/${index + 1} - ${title || "Document"}.pdf`, file.data);
  }
  zip.file("Readie Notes.pdf", await combinedNotesPdf(notes, false));
  const noteText = notes.flatMap(({ fileName, notebook, highlights, summaries }) => {
    const sections = [
      notesPlainText(notebook),
      ...highlights.map(({ page, quote }) => quote && `Page ${page}: ${quote}`),
      ...summaries.map(({ text }) => text),
    ].filter((text) => text.trim());
    return sections.length ? [[fileName, ...sections].join("\n\n")] : [];
  });
  zip.file("Readie Notes.txt", noteText.join("\n\n--------------------\n\n"));
  zip.file(SNAPSHOT_PATH, await snapshot.arrayBuffer());
  zip.file("Read Me.txt", [
    "Open the PDFs in Preview or another PDF viewer.",
    "Readie Notes.pdf contains your notes, quotes and summaries.",
    "The Documents folder contains copies of the stored PDFs. Readie annotations and reading positions are in the restore file.",
    "To restore your working library, open Readie with an empty library and choose Restore library backup, then select this ZIP.",
    "This ZIP contains your private documents and notes. Keep it somewhere you trust.",
  ].join("\n\n"));
  return new Uint8Array(await zip.generateAsync({ type: "arraybuffer" }));
}
