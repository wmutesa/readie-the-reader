import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { deleteDatabase, openDatabase } from "./database";
import { READIE_MIGRATIONS, type ReadieSchema } from "./schema";

afterEach(() => deleteDatabase("reader"));

describe("READIE_MIGRATIONS", () => {
  it("upgrades a version 2 database to version 3 and keeps the Reader's data", async () => {
    const v2 = openDatabase<ReadieSchema>({ appId: "reader", migrations: READIE_MIGRATIONS.slice(0, 2) });
    await v2.collection("readerFiles").put({
      id: "f", name: "a.pdf", data: new ArrayBuffer(4), pageCount: 1, lastPage: 1, addedAt: 1,
    });
    await v2.collection("highlights").put({
      id: "h", fileId: "f", page: 1, start: 0, end: 3, color: "blue", quote: "abc", prefix: "", suffix: "", createdAt: 1,
    });
    v2.close();

    const v3 = openDatabase<ReadieSchema>({ appId: "reader", migrations: READIE_MIGRATIONS });
    expect((await v3.collection("readerFiles").get("f"))?.name).toBe("a.pdf");
    expect(await v3.collection("highlights").count()).toBe(1);
    expect(await v3.collection("readerNotes").count()).toBe(0);
    expect(await v3.collection("summaries").count()).toBe(0);
    // The leftover suite tables are gone.
    expect(() => v3.collection("discussions")).toThrow();
    v3.close();
  });
});
