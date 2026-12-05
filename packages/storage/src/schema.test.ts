import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { deleteDatabase, openDatabase } from "./database";
import { READIE_MIGRATIONS, type ReadieSchema } from "./schema";

afterEach(() => deleteDatabase("reader"));

describe("READIE_MIGRATIONS", () => {
  it("upgrades a version 2 database to the current version and keeps the Reader's data", async () => {
    const v2 = openDatabase<ReadieSchema>({ appId: "reader", migrations: READIE_MIGRATIONS.slice(0, 2) });
    await v2.collection("readerFiles").put({
      id: "f", name: "a.pdf", data: new ArrayBuffer(4), pageCount: 1, lastPage: 1, addedAt: 1,
    });
    await v2.collection("highlights").put({
      id: "h", fileId: "f", page: 1, start: 0, end: 3, color: "blue", quote: "abc", prefix: "", suffix: "", createdAt: 1,
    });
    v2.close();

    const current = openDatabase<ReadieSchema>({ appId: "reader", migrations: READIE_MIGRATIONS });
    expect((await current.collection("readerFiles").get("f"))?.name).toBe("a.pdf");
    expect(await current.collection("highlights").count()).toBe(1);
    expect(await current.collection("readerNotes").count()).toBe(0);
    expect(await current.collection("summaries").count()).toBe(0);
    expect(await current.collection("fileInfo").get("f")).toEqual({ id: "f", name: "a.pdf", addedAt: 1, pageCount: 1, sourceType: undefined });
    // The leftover suite tables are gone.
    expect(() => current.collection("discussions")).toThrow();
    current.close();
  });

  it.each([3, 4, 5, 6])("preserves existing records and bytes from schema v%i", async (version) => {
    const old = openDatabase<ReadieSchema>({ appId: "reader", migrations: READIE_MIGRATIONS.slice(0, version) });
    const pdf = { id: "f", name: "old.pdf", data: Uint8Array.of(10, 20, 30).buffer, pageCount: 2, lastPage: 2, addedAt: 1 };
    const note = { id: "n", fileId: "f", page: 2, kind: "note", text: "older note", start: 0, end: 0, quote: "", prefix: "", suffix: "", line: 0, resolved: false, replies: [], createdAt: 1, updatedAt: 2 } as const;
    const summary = { id: "s", fileId: "f", scope: "all", fromPage: 1, toPage: 2, text: "older summary", updatedAt: 2 } as const;
    const drawing = { id: "d", fileId: "f", page: 1, tool: "pen", color: "blue", width: 1, points: [[0, 1], [2, 3]] as [number, number][], createdAt: 2 } as const;
    const notebook = { id: "f", fileId: "f", text: "older notebook", updatedAt: 3 };
    const markImport = { fileId: "f", importedAt: 4 };
    await old.collection("readerFiles").put(pdf);
    await old.collection("readerNotes").put({ ...note, replies: [] });
    await old.collection("summaries").put(summary);
    if (version >= 4) await old.collection("drawings").put(drawing);
    if (version >= 5) await old.collection("notebooks").put(notebook);
    if (version >= 6) await old.collection("markImports").put(markImport);
    old.close();

    const current = openDatabase<ReadieSchema>({ appId: "reader", migrations: READIE_MIGRATIONS });
    try {
      expect(await current.collection("readerFiles").get("f")).toEqual(pdf);
      expect(await current.collection("fileInfo").get("f")).toEqual({ id: "f", name: "old.pdf", addedAt: 1, pageCount: 2, sourceType: undefined });
      expect(await current.collection("readerNotes").get("n")).toEqual(note);
      expect(await current.collection("summaries").get("s")).toEqual(summary);
      expect(await current.collection("drawings").get("d")).toEqual(version >= 4 ? drawing : undefined);
      expect(await current.collection("notebooks").get("f")).toEqual(version >= 5 ? notebook : undefined);
      expect(await current.collection("markImports").get("f")).toEqual(version >= 6 ? markImport : undefined);
    } finally {
      current.close();
    }
  });
});
