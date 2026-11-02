// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { deleteDatabase, openReadieDatabase, type HighlightRecord, type NoteRecord } from "@readie/storage";
import { useAnnotations } from "./useAnnotations";

afterEach(() => deleteDatabase("reader"));

const highlight: HighlightRecord = {
  id: "h1", fileId: "f1", page: 1, start: 0, end: 5, color: "yellow", quote: "Hello", prefix: "", suffix: "", createdAt: 1,
};
const comment: NoteRecord = {
  id: "c1", fileId: "f1", page: 1, kind: "comment", text: "Why?", start: 0, end: 5, quote: "Hello", prefix: "", suffix: "",
  line: 1, resolved: false, replies: [], createdAt: 1, updatedAt: 1,
};

describe("useAnnotations", () => {
  it("saves highlights, notes, replies and resolving, and brings them back after a reload", async () => {
    const db = openReadieDatabase("reader");
    const first = renderHook(() => useAnnotations(db, "f1"));
    await waitFor(() => expect(first.result.current.ready).toBe(true));

    await act(async () => {
      await first.result.current.addHighlights([highlight]);
      await first.result.current.addNote(comment);
    });
    await act(async () => {
      await first.result.current.addReply("c1", "Because.");
      await first.result.current.setResolved("c1", true);
      await first.result.current.editNote("c1", "Why so?");
    });
    expect(first.result.current.notes[0]).toMatchObject({ text: "Why so?", resolved: true });
    expect(first.result.current.notes[0]?.replies.map((r) => r.text)).toEqual(["Because."]);
    first.unmount();

    // A new session reads the same data from the database.
    const second = renderHook(() => useAnnotations(db, "f1"));
    await waitFor(() => expect(second.result.current.ready).toBe(true));
    expect(second.result.current.highlights).toHaveLength(1);
    expect(second.result.current.notes[0]).toMatchObject({ resolved: true, text: "Why so?" });
    expect(second.result.current.notes[0]?.replies).toHaveLength(1);
    db.close();
  });

  it("keeps each file's annotations apart and removes what is deleted", async () => {
    const db = openReadieDatabase("reader");
    const hook = renderHook(({ id }) => useAnnotations(db, id), { initialProps: { id: "f1" } });
    await waitFor(() => expect(hook.result.current.ready).toBe(true));
    await act(async () => {
      await hook.result.current.addHighlights([highlight]);
    });

    hook.rerender({ id: "f2" });
    await waitFor(() => expect(hook.result.current.ready).toBe(true));
    expect(hook.result.current.highlights).toEqual([]);

    hook.rerender({ id: "f1" });
    await waitFor(() => expect(hook.result.current.highlights).toHaveLength(1));
    await act(async () => {
      await hook.result.current.removeHighlight("h1");
    });
    expect(hook.result.current.highlights).toEqual([]);
    expect(await db.collection("highlights").count()).toBe(0);
    db.close();
  });
});
