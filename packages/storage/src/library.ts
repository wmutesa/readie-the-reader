import type { Database } from "./database";
import { libraryFileInfo, type ReaderFileRecord, type ReadieSchema } from "./schema";

const annotations = ["highlights", "readerNotes", "summaries", "drawings", "notebooks"] as const;
export const LIBRARY_STORES = ["readerFiles", "fileInfo", ...annotations, "markImports", "research"] as const;

export async function putLibraryFile(db: Database<ReadieSchema>, record: ReaderFileRecord): Promise<void> {
  await db.transaction("rw", ["readerFiles", "fileInfo"], async () => {
    await db.collection("readerFiles").put(record);
    await db.collection("fileInfo").put(libraryFileInfo(record));
  });
}

export async function deleteLibraryFile(db: Database<ReadieSchema>, id: string): Promise<void> {
  await db.transaction("rw", LIBRARY_STORES, async () => {
    for (const store of annotations) {
      const collection = db.collection(store);
      for (const record of await collection.where("fileId", id)) await collection.delete(record.id);
    }
    const research = db.collection("research");
    await research.delete(id);
    for (const row of await research.list()) {
      if (row.resources.includes(id)) await research.put({ ...row, resources: row.resources.filter((target) => target !== id) });
    }
    await db.collection("markImports").delete(id);
    await db.collection("fileInfo").delete(id);
    await db.collection("readerFiles").delete(id);
  });
}

export async function updateLastPage(db: Database<ReadieSchema>, id: string, lastPage: number): Promise<void> {
  await db.transaction("rw", ["readerFiles"], async () => {
    const files = db.collection("readerFiles");
    const record = await files.get(id);
    if (record && record.lastPage !== lastPage) await files.put({ ...record, lastPage });
  });
}
