// The only file that talks to PDF.js. Everything else in PRIME Reader uses these wrappers.
import { buildPageText, type PageText } from "./textModel";

export * from "./textModel";
export const PACKAGE_NAME = "@prime/pdf";

type PdfJs = typeof import("pdfjs-dist");
let pdfjsPromise: Promise<PdfJs> | null = null;

// PDF.js is loaded on first use so importing this package stays light (and works in tests).
// The worker runs PDF parsing off the main thread; it is bundled with the app, not fetched from a CDN.
function loadPdfJs(): Promise<PdfJs> {
  pdfjsPromise ??= import("pdfjs-dist").then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
    return pdfjs;
  });
  return pdfjsPromise;
}

/** A run of text on the page, in PDF points, as PDF.js reports it. */
export interface PdfTextItem {
  str: string;
  hasEOL: boolean;
  /** Position matrix [a, b, c, d, e, f] in PDF user space. */
  transform: number[];
  width: number;
  height: number;
  /** PDF.js's generic fallback for the item's font: "sans-serif", "serif" or "monospace". */
  fontFamily: string;
}

/** Where one text item is on screen at a given scale (CSS pixels, top-left origin). */
export interface ScreenBox {
  left: number;
  top: number;
  fontSize: number;
  width: number;
  rotation: number;
}

export interface RenderHandle {
  /** Resolves when drawing finishes; rejects with a cancel error if cancelled. */
  readonly done: Promise<void>;
  cancel(): void;
}

export interface PdfPage {
  /** 1-based page number. */
  readonly number: number;
  /** Page size in PDF points at scale 1. */
  readonly width: number;
  readonly height: number;
  getTextItems(): Promise<PdfTextItem[]>;
  /** Text of the page with offsets (what selections and highlights refer to). */
  getText(): Promise<PageText & { items: PdfTextItem[] }>;
  /** Draws the page onto a canvas at `scale` (1 = 72 dpi). Call cancel() before drawing again. */
  render(canvas: HTMLCanvasElement, scale: number): RenderHandle;
  /** Screen boxes for every item at `scale`, in the same order as getTextItems(). */
  layout(items: readonly PdfTextItem[], scale: number): ScreenBox[];
}

export interface PdfDocument {
  readonly numPages: number;
  getPage(number: number): Promise<PdfPage>;
  destroy(): Promise<void>;
}

export async function openPdf(data: ArrayBuffer | Uint8Array): Promise<PdfDocument> {
  const pdfjs = await loadPdfJs();
  // PDF.js may transfer the buffer to the worker, so give it a private copy.
  const bytes = data instanceof Uint8Array ? data.slice() : new Uint8Array(data.slice(0));
  const task = pdfjs.getDocument({ data: bytes });
  const doc = await task.promise;

  return {
    numPages: doc.numPages,
    async getPage(number) {
      const page = await doc.getPage(number);
      const base = page.getViewport({ scale: 1 });

      const getTextItems = async (): Promise<PdfTextItem[]> => {
        const content = await page.getTextContent();
        return content.items
          .filter((item): item is Extract<typeof item, { str: string }> => "str" in item)
          .map((item) => ({
            str: item.str,
            hasEOL: item.hasEOL,
            transform: item.transform,
            width: item.width,
            height: item.height,
            fontFamily: content.styles[item.fontName]?.fontFamily ?? "sans-serif",
          }));
      };

      return {
        number,
        width: base.width,
        height: base.height,
        getTextItems,
        async getText() {
          const items = await getTextItems();
          return { ...buildPageText(items), items };
        },
        render(canvas, scale) {
          const viewport = page.getViewport({ scale });
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          const context = canvas.getContext("2d");
          if (!context) throw new Error("Canvas is not available");
          const task = page.render({ canvasContext: context, viewport, canvas });
          return { done: task.promise, cancel: () => task.cancel() };
        },
        layout(items, scale) {
          const viewport = page.getViewport({ scale });
          return items.map((item) => {
            const m = pdfjs.Util.transform(viewport.transform, item.transform);
            return {
              left: m[4],
              top: m[5] - Math.hypot(m[2], m[3]),
              fontSize: Math.hypot(m[2], m[3]),
              width: item.width * scale,
              rotation: Math.atan2(m[1], m[0]),
            };
          });
        },
      };
    },
    async destroy() {
      await doc.destroy();
    },
  };
}
