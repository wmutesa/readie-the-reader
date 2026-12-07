import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteDatabase, deleteLibraryFile, exportLibrary, LIBRARY_STORES, openReadieDatabase, putLibraryFile, restoreLibrary, updateLastPage } from "./index";

let db: ReturnType<typeof openReadieDatabase>;
const file = { id: "doc", name: "paper.pdf", data: new TextEncoder().encode("%PDF-1.7\n").buffer, pageCount: 2, lastPage: 1, addedAt: 5 };

beforeEach(() => { db = openReadieDatabase("reader"); });
afterEach(async () => {
  db.close();
  await deleteDatabase("reader");
});

async function fillLibrary() {
  await putLibraryFile(db, file);
  await db.collection("highlights").put({ id: "h", fileId: "doc", page: 1, start: 0, end: 3, color: "blue", quote: "abc", prefix: "", suffix: "", createdAt: 1 });
  await db.collection("readerNotes").put({ id: "n", fileId: "doc", page: 1, kind: "comment", text: "old", start: 0, end: 0, quote: "", prefix: "", suffix: "", line: 0, resolved: false, replies: [{ id: "reply", text: "reply", createdAt: 2 }], createdAt: 1, updatedAt: 2 });
  await db.collection("summaries").put({ id: "s", fileId: "doc", scope: "all", fromPage: 1, toPage: 2, text: "summary", updatedAt: 2 });
  await db.collection("drawings").put({ id: "d", fileId: "doc", page: 1, tool: "pen", color: "black", width: 2, points: [[0, 1], [2, 3]], createdAt: 1 });
  await db.collection("notebooks").put({ id: "doc", fileId: "doc", text: "notes", updatedAt: 2 });
  await db.collection("research").put({
    id: "doc", fileId: "doc", status: "Reviewed", priority: "High", reviewDate: "2026-12-06",
    tags: ["Methods"], resources: [],
    passages: [{ id: "p", page: 1, start: 0, end: 3, quote: "abc", prefix: "", suffix: "" }],
    connections: [], activity: [{ id: "a", at: 3, text: "Reviewed methods", kind: "note" }],
  });
  await db.collection("markImports").put({ fileId: "doc", importedAt: 3 });
}

function dump() {
  return Promise.all(LIBRARY_STORES.map((store) => db.collection(store).list()));
}

describe("library storage", () => {
  it("round trips documents, annotations, notebooks, summaries, research and import state", async () => {
    await fillLibrary();
    await updateLastPage(db, file.id, 2);
    const original = await dump();
    const backup = await exportLibrary(db);
    await expect(restoreLibrary(db, backup)).rejects.toThrow("empty");
    expect(await dump()).toEqual(original);
    await deleteLibraryFile(db, file.id);
    expect((await dump()).flat()).toEqual([]);
    await restoreLibrary(db, backup);
    expect(await dump()).toEqual(original);
    expect(await db.collection("fileInfo").get(file.id)).not.toHaveProperty("data");
  });

  it("restores backups made before the research store was added", async () => {
    await fillLibrary();
    const legacy = JSON.parse(await (await exportLibrary(db)).text());
    delete legacy.data.research;
    await deleteLibraryFile(db, file.id);
    await restoreLibrary(db, new Blob([JSON.stringify(legacy)]));
    expect(await db.collection("notebooks").count()).toBe(1);
    expect(await db.collection("research").count()).toBe(0);
  });

  it("removes links to deleted resources", async () => {
    await fillLibrary();
    await putLibraryFile(db, { ...file, id: "resource" });
    const research = db.collection("research");
    const record = (await research.get(file.id))!;
    await research.put({ ...record, resources: ["resource"] });
    await deleteLibraryFile(db, "resource");
    expect(await research.get(file.id)).toEqual(record);
  });

  it("rejects corrupt records before modifying the library", async () => {
    await fillLibrary();
    const backup = JSON.parse(await (await exportLibrary(db)).text());
    backup.data.drawings[0].points = "invalid";
    await deleteLibraryFile(db, file.id);
    await expect(restoreLibrary(db, new Blob([JSON.stringify(backup)]))).rejects.toThrow("valid Readie");
    expect((await dump()).flat()).toEqual([]);
  });

  it("rolls back a restore that runs out of space after writing documents", async () => {
    await fillLibrary();
    const backup = await exportLibrary(db);
    await deleteLibraryFile(db, file.id);
    const collection = db.collection.bind(db);
    const mock = vi.spyOn(db, "collection").mockImplementation((store) => {
      const target = collection(store);
      if (store === "notebooks") target.put = async () => { throw new DOMException("Storage is full.", "QuotaExceededError"); };
      return target;
    });
    await expect(restoreLibrary(db, backup)).rejects.toMatchObject({ name: "QuotaExceededError" });
    mock.mockRestore();
    expect((await dump()).flat()).toEqual([]);
    await restoreLibrary(db, backup);
    expect(await db.collection("readerFiles").count()).toBe(1);
  });

  it("rolls back a deletion when a later store fails", async () => {
    await fillLibrary();
    const original = await dump();
    const collection = db.collection.bind(db);
    const mock = vi.spyOn(db, "collection").mockImplementation((store) => {
      const target = collection(store);
      if (store === "markImports") target.delete = async () => { throw new Error("write failed"); };
      return target;
    });
    await expect(deleteLibraryFile(db, file.id)).rejects.toThrow("write failed");
    mock.mockRestore();
    expect(await dump()).toEqual(original);
  });

  it("does not recreate a file when a deferred reading-position write follows deletion", async () => {
    await putLibraryFile(db, file);
    await Promise.all([deleteLibraryFile(db, file.id), updateLastPage(db, file.id, 2)]);
    expect(await db.collection("readerFiles").get(file.id)).toBeUndefined();
  });
});
