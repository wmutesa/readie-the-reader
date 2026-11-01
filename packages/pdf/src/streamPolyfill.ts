/**
 * Older Safari (and the macOS app's engine on older macOS) cannot loop over a ReadableStream with
 * `for await … of`. PDF.js reads every page's text that way, so without this every document failed
 * to open with "undefined is not a function". This adds the missing piece, only where it is missing.
 */
export function addStreamIteration(Stream: { prototype: object } | undefined = globalThis.ReadableStream): void {
  if (!Stream || Symbol.asyncIterator in Stream.prototype) return;
  Object.defineProperty(Stream.prototype, Symbol.asyncIterator, {
    configurable: true,
    writable: true,
    value: async function* (this: ReadableStream<unknown>) {
      const reader = this.getReader();
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) return;
          yield value;
        }
      } finally {
        reader.releaseLock();
      }
    },
  });
}
