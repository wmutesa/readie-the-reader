import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { databaseName, deleteDatabase, openDatabase, type Migration } from "./index";

interface Doc {
  id: string;
  type: "writer" | "reader";
  title: string;
}

interface Schema {
  documents: Doc;
}

const v1: Migration<Schema> = {
  version: 1,
  stores: { documents: { key: "id", indexes: ["type"] } },
};

afterEach(async () => {
  await deleteDatabase("reader");
  await deleteDatabase("writer");
});

describe("databaseName", () => {
  it("gives each app its own namespace", () => {
    expect(databaseName("wrider")).toBe("wrider");
    expect(databaseName("reader")).toBe("wrider-reader");
  });
});

describe("openDatabase", () => {
  it("puts, gets, lists, finds by index and deletes", async () => {
    const db = openDatabase<Schema>({ appId: "reader", migrations: [v1] });
    const docs = db.collection("documents");
    await docs.put({ id: "a", type: "reader", title: "Paper" });
    await docs.put({ id: "b", type: "writer", title: "Draft" });

    expect(await docs.get("a")).toEqual({ id: "a", type: "reader", title: "Paper" });
    expect(await docs.count()).toBe(2);
    expect((await docs.where("type", "writer")).map((d) => d.id)).toEqual(["b"]);

    await docs.delete("a");
    expect((await docs.list()).map((d) => d.id)).toEqual(["b"]);
    db.close();
  });

  it("keeps apps' data apart", async () => {
    const reader = openDatabase<Schema>({ appId: "reader", migrations: [v1] });
    const writer = openDatabase<Schema>({ appId: "writer", migrations: [v1] });
    await reader.collection("documents").put({ id: "a", type: "reader", title: "Paper" });

    expect(await writer.collection("documents").count()).toBe(0);
    reader.close();
    writer.close();
  });

  it("runs migrations on existing data", async () => {
    const first = openDatabase<Schema>({ appId: "reader", migrations: [v1] });
    await first.collection("documents").put({ id: "a", type: "reader", title: "paper" });
    first.close();

    const v2: Migration<Schema> = {
      version: 2,
      stores: {},
      upgrade: (ctx) =>
        ctx.modifyAll("documents", (doc) => {
          doc.title = doc.title.toUpperCase();
        }),
    };
    const second = openDatabase<Schema>({ appId: "reader", migrations: [v1, v2] });
    expect((await second.collection("documents").get("a"))?.title).toBe("PAPER");
    second.close();
  });
});
