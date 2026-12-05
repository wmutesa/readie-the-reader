// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { openPdf, type PdfDocument } from "@readie/pdf";
import { deleteDatabase, openReadieDatabase, putLibraryFile } from "@readie/storage";
import { useDocument } from "./useDocument";

vi.mock("@readie/pdf", () => ({ openPdf: vi.fn() }));
vi.mock("./importMarks", () => ({ importPdfMarks: vi.fn(async () => false) }));

afterEach(async () => {
  vi.resetAllMocks();
  await deleteDatabase("reader");
});

it("keeps the most recent document when an earlier open finishes metadata late", async () => {
  const db = openReadieDatabase("reader");
  const data = new ArrayBuffer(2);
  await putLibraryFile(db, { id: "new", name: "new.pdf", data, addedAt: 1, pageCount: 1, lastPage: 1 });
  await putLibraryFile(db, { id: "old", name: "old.pdf", data, addedAt: 2, pageCount: 1, lastPage: 1 });
  const page = { getText: vi.fn(async () => ({ text: "page" })) };
  let resolveMetadata = () => {};
  const metadata = new Promise<void>((resolve) => { resolveMetadata = resolve; });
  const old = { numPages: 1, getPage: async () => page, getInfo: vi.fn(async () => { await metadata; return {}; }), destroy: vi.fn(async () => {}) };
  const current = { numPages: 1, getPage: async () => page, getInfo: async () => ({}), destroy: vi.fn(async () => {}) };
  vi.mocked(openPdf).mockResolvedValueOnce(old as unknown as PdfDocument).mockResolvedValueOnce(current as unknown as PdfDocument);
  const hook = renderHook(() => useDocument(db));
  try {
    await waitFor(() => expect(old.getInfo).toHaveBeenCalled());
    await act(async () => { await hook.result.current.open("new"); });
    expect(vi.mocked(openPdf).mock.calls[0]?.[1]?.aborted).toBe(true);
    expect(hook.result.current.active?.id).toBe("new");
    await act(async () => { resolveMetadata(); });
    await waitFor(() => expect(old.destroy).toHaveBeenCalledOnce());
    expect(hook.result.current.active?.id).toBe("new");
  } finally {
    hook.unmount();
    db.close();
  }
  expect(current.destroy).toHaveBeenCalledOnce();
});
