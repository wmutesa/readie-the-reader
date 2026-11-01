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
  /** The visible area in PDF user space: [left, bottom, right, top]. */
  readonly view: [number, number, number, number];
  getTextItems(): Promise<PdfTextItem[]>;
  /** Text of the page with offsets (what selections and highlights refer to). */
  getText(): Promise<PageText & { items: PdfTextItem[] }>;
  /**
   * Draws the page onto a canvas at `scale` (1 = 72 dpi). The canvas gets `pixelRatio` device
   * pixels per CSS pixel (the screen's density, so text stays sharp on Retina displays); size it
   * with CSS. Call cancel() before drawing again.
   */
  render(canvas: HTMLCanvasElement, scale: number, pixelRatio?: number): RenderHandle;
  /** Screen boxes for every item at `scale`, in the same order as getTextItems(). */
  layout(items: readonly PdfTextItem[], scale: number): ScreenBox[];
}

/** What the PDF says about itself (all optional: many PDFs leave these empty). */
export interface PdfInfo {
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string;
  creator?: string;
  producer?: string;
  created?: Date;
  modified?: Date;
  pdfVersion?: string;
}

/** Reads a PDF date such as "D:20240115093000+01'00'". Returns undefined when it cannot. */
export function parsePdfDate(value: unknown): Date | undefined {
  if (typeof value !== "string") return undefined;
  const m = /^(?:D:)?(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?(Z|[+-]\d{2}'?\d{2}'?)?/.exec(value.trim());
  if (!m) return undefined;
  const [, y, mo = "01", d = "01", h = "00", mi = "00", sec = "00", zone] = m;
  let offset = "Z";
  if (zone && zone !== "Z") offset = `${zone.slice(0, 3)}:${zone.replace(/'/g, "").slice(3, 5) || "00"}`;
  const date = new Date(`${y}-${mo}-${d}T${h}:${mi}:${sec}${offset}`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export interface PdfDocument {
  readonly numPages: number;
  getInfo(): Promise<PdfInfo>;
  getPage(number: number): Promise<PdfPage>;
  destroy(): Promise<void>;
}

/** Safari refuses canvases above about 16.7 million pixels; stay under it. */
export const MAX_CANVAS_PIXELS = 16_000_000;

function defaultPixelRatio(): number {
  return typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
}

/**
 * Device pixels per CSS pixel for a page of `width` × `height` CSS pixels: the screen density,
 * lowered only as far as needed to keep the canvas under MAX_CANVAS_PIXELS.
 */
export function cappedPixelRatio(width: number, height: number, pixelRatio: number): number {
  const area = width * height;
  if (area <= 0) return pixelRatio;
  return Math.min(pixelRatio, Math.sqrt(MAX_CANVAS_PIXELS / area));
}

export async function openPdf(data: ArrayBuffer | Uint8Array): Promise<PdfDocument> {
  const pdfjs = await loadPdfJs();
  // PDF.js may transfer the buffer to the worker, so give it a private copy.
  const bytes = data instanceof Uint8Array ? data.slice() : new Uint8Array(data.slice(0));
  // No eval: keeps PDF.js working under the strict Content-Security-Policy the site sends.
  const task = pdfjs.getDocument({ data: bytes, isEvalSupported: false });
  const doc = await task.promise;

  return {
    numPages: doc.numPages,
    async getInfo() {
      const info = (await doc.getMetadata()).info as unknown as Record<string, unknown>;
      const text = (key: string) => (typeof info[key] === "string" && (info[key] as string).trim() ? (info[key] as string).trim() : undefined);
      return {
        title: text("Title"),
        author: text("Author"),
        subject: text("Subject"),
        keywords: text("Keywords"),
        creator: text("Creator"),
        producer: text("Producer"),
        created: parsePdfDate(info.CreationDate),
        modified: parsePdfDate(info.ModDate),
        pdfVersion: text("PDFFormatVersion"),
      };
    },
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
        view: page.view as [number, number, number, number],
        getTextItems,
        async getText() {
          const items = await getTextItems();
          return { ...buildPageText(items), items };
        },
        render(canvas, scale, pixelRatio = defaultPixelRatio()) {
          const viewport = page.getViewport({ scale });
          const ratio = cappedPixelRatio(viewport.width, viewport.height, pixelRatio);
          canvas.width = Math.floor(viewport.width * ratio);
          canvas.height = Math.floor(viewport.height * ratio);
          const context = canvas.getContext("2d");
          if (!context) throw new Error("Canvas is not available");
          const task = page.render({
            canvasContext: context,
            viewport,
            canvas,
            transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
          });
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
