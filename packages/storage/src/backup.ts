import type { Database } from "./database";
import { LIBRARY_STORES } from "./library";
import { CONNECTION_COLORS, CONNECTION_TYPES, READING_PRIORITIES, READING_STATUSES, libraryFileInfo, type ReadieSchema } from "./schema";

const backupStores = ["readerFiles", "highlights", "readerNotes", "summaries", "drawings", "notebooks", "markImports", "research"] as const;
type BackupStore = (typeof backupStores)[number];
type Library = { [K in BackupStore]: ReadieSchema[K][] };

const invalid = () => new Error("This file is not a valid Readie library backup.");
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const finite = (value: unknown) => typeof value === "number" && Number.isFinite(value);
const oneOf = (value: unknown, ...choices: string[]) => typeof value === "string" && choices.includes(value);
const isColor = (value: unknown) => oneOf(value, "yellow", "orange", "red", "pink", "purple", "blue", "teal", "green", "gray", "black", "white");
const isTone = (value: unknown) => value === undefined || oneOf(value, "light", "strong");
const strings = (row: Record<string, unknown>, ...keys: string[]) => keys.every((key) => typeof row[key] === "string");
const numbers = (row: Record<string, unknown>, ...keys: string[]) => keys.every((key) => finite(row[key]));

const validate: Record<BackupStore, (row: Record<string, unknown>) => boolean> = {
  readerFiles: (row) => strings(row, "name", "data") && numbers(row, "addedAt", "pageCount", "lastPage")
    && (row.sourceUrl === undefined || typeof row.sourceUrl === "string")
    && (row.requestedUrl === undefined || typeof row.requestedUrl === "string")
    && (row.sourceType === undefined || oneOf(row.sourceType, "pdf", "image", "text", "markdown", "html", "docx", "web")),
  highlights: (row) => strings(row, "quote", "prefix", "suffix") && numbers(row, "page", "start", "end", "createdAt")
    && isColor(row.color) && isTone(row.tone)
    && (row.style === undefined || oneOf(row.style, "highlight", "underline", "strike")),
  readerNotes: (row) => strings(row, "text", "quote", "prefix", "suffix") && numbers(row, "page", "start", "end", "line", "createdAt", "updatedAt")
    && oneOf(row.kind, "note", "comment") && typeof row.resolved === "boolean"
    && Array.isArray(row.replies) && row.replies.every((reply) => record(reply) && strings(reply, "id", "text") && finite(reply.createdAt)),
  summaries: (row) => strings(row, "text") && numbers(row, "fromPage", "toPage", "updatedAt") && oneOf(row.scope, "page", "range", "all"),
  drawings: (row) => numbers(row, "page", "width", "createdAt") && oneOf(row.tool, "pen", "marker") && isColor(row.color) && isTone(row.tone)
    && Array.isArray(row.points) && row.points.every((point) => Array.isArray(point) && point.length === 2 && point.every(finite)),
  notebooks: (row) => strings(row, "text") && finite(row.updatedAt) && row.id === row.fileId,
  research: (row) => row.id === row.fileId && strings(row, "reviewDate")
    && oneOf(row.status, ...READING_STATUSES) && oneOf(row.priority, ...READING_PRIORITIES)
    && Array.isArray(row.tags) && row.tags.every((tag) => typeof tag === "string")
    && Array.isArray(row.resources) && row.resources.every((id) => typeof id === "string")
    && Array.isArray(row.passages) && row.passages.every((item) => record(item) && strings(item, "id", "quote", "prefix", "suffix") && numbers(item, "page", "start", "end"))
    && Array.isArray(row.connections) && row.connections.every((item) => record(item)
      && strings(item, "id", "from", "to", "marker") && typeof item.dashed === "boolean"
      && oneOf(item.relation, ...CONNECTION_TYPES) && oneOf(item.color, ...CONNECTION_COLORS))
    && Array.isArray(row.activity) && row.activity.every((item) => record(item) && strings(item, "id", "text")
      && finite(item.at) && oneOf(item.kind, "change", "note")),
  markImports: (row) => finite(row.importedAt),
};

function encode(data: ArrayBuffer): string {
  const bytes = new Uint8Array(data);
  // A multiple of three lets each chunk share the same base64 padding rules.
  const step = 24 * 1024;
  const chunks: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += step) {
    chunks.push(btoa(String.fromCharCode(...bytes.subarray(offset, offset + step))));
  }
  return chunks.join("");
}

function decode(data: string): ArrayBuffer {
  try {
    const bytes = atob(data);
    // A PDF header can appear within the first 1024 bytes.
    if (!bytes.slice(0, 1024).includes("%PDF-")) throw invalid();
    return Uint8Array.from(bytes, (char) => char.charCodeAt(0)).buffer;
  } catch {
    throw invalid();
  }
}

/** Takes a consistent snapshot of all saved documents and their records. */
export async function exportLibrary(db: Database<ReadieSchema>): Promise<Blob> {
  const entries = await db.transaction("r", backupStores, async () =>
    Promise.all(backupStores.map(async (store) => [store, await db.collection(store).list()] as const)),
  );
  const library = Object.fromEntries(entries) as Library;
  const ids = new Set(library.readerFiles.map(({ id }) => id));
  const parts: BlobPart[] = ['{"format":"readie-library","version":1,"data":{'];
  for (const [index, store] of backupStores.entries()) {
    if (index > 0) parts.push(",");
    parts.push(JSON.stringify(store), ":[");
    let first = true;
    for (const row of library[store]) {
      if ("fileId" in row && !ids.has(row.fileId)) continue; // Older builds could leave orphaned records after deletion.
      if (!first) parts.push(",");
      parts.push(JSON.stringify("data" in row ? { ...row, data: encode(row.data) } : row));
      first = false;
    }
    parts.push("]");
  }
  parts.push("}}");
  return new Blob(parts, { type: "application/json" });
}

function parseLibrary(text: string): Library {
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    throw invalid();
  }
  if (!record(input) || input.format !== "readie-library" || !record(input.data)) throw invalid();
  if (input.version !== 1) throw new Error("This backup uses a version of the format that Readie cannot open.");
  const files = new Set<string>();
  const data = input.data;
  const entries = backupStores.map((store) => {
    const rows = store === "research" && data[store] === undefined ? [] : data[store];
    if (!Array.isArray(rows)) throw invalid();
    const seen = new Set<string>();
    const decoded = rows.map((row: unknown) => {
      if (!record(row)) throw invalid();
      const key = store === "markImports" ? row.fileId : row.id;
      if (typeof key !== "string" || !key || seen.has(key) || !validate[store](row)) throw invalid();
      seen.add(key);
      if (store === "readerFiles") {
        files.add(key);
        return { ...row, data: decode(row.data as string) };
      }
      if (typeof row.fileId !== "string" || !files.has(row.fileId)) throw invalid();
      return row;
    });
    return [store, decoded] as const;
  });
  return Object.fromEntries(entries) as unknown as Library;
}

/** Restores a validated snapshot into an empty library. Any failed write rolls back the whole restore. */
export async function restoreLibrary(db: Database<ReadieSchema>, backup: Blob): Promise<void> {
  const library = parseLibrary(await backup.text());
  await db.transaction("rw", LIBRARY_STORES, async () => {
    if (await db.collection("readerFiles").count()) {
      throw new Error("Restore requires an empty Readie library. Use a separate browser profile to keep your current library.");
    }
    for (const store of backupStores) {
      const collection = db.collection(store);
      for (const row of library[store]) await collection.put(row);
    }
    for (const file of library.readerFiles) await db.collection("fileInfo").put(libraryFileInfo(file));
  });
}
