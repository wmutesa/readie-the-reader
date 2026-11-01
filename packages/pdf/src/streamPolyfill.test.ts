import { describe, expect, it } from "vitest";
import { addStreamIteration } from "./streamPolyfill";

describe("addStreamIteration", () => {
  it("lets older browsers loop over a stream with for await", async () => {
    // A stream class like older Safari's: it has getReader() but no async iterator.
    class OldStream {
      constructor(private chunks: number[]) {}
      getReader() {
        const chunks = [...this.chunks];
        return { read: async () => (chunks.length ? { done: false, value: chunks.shift() } : { done: true, value: undefined }), releaseLock() {} };
      }
    }
    addStreamIteration(OldStream);
    const seen: number[] = [];
    for await (const n of new OldStream([1, 2, 3]) as unknown as AsyncIterable<number>) seen.push(n);
    expect(seen).toEqual([1, 2, 3]);
  });

  it("leaves browsers that already support it alone", () => {
    const native = ReadableStream.prototype[Symbol.asyncIterator as keyof ReadableStream];
    addStreamIteration();
    expect(ReadableStream.prototype[Symbol.asyncIterator as keyof ReadableStream]).toBe(native);
  });
});
