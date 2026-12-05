// The only file that talks to PDF.js. Everything else in Readie uses these wrappers.
import { addStreamIteration } from "./streamPolyfill";
import { buildPageText, type PageText } from "./textModel";

export * from "./textModel";
export const PACKAGE_NAME = "@readie/pdf";

type PdfJs = typeof import("pdfjs-dist/legacy/build/pdf.mjs");
let pdfjsPromise: Promise<PdfJs> | null = null;

// PDF.js is loaded on first use so importing this package stays light (and works in tests).
// The worker runs PDF parsing off the main thread; it is bundled with the app, not fetched from a CDN.
// The *legacy* build is used: the modern one needs very recent browsers (older Safari failed with
// "undefined is not a function" on its stream reading); the legacy build adds what is missing.
function loadPdfJs(): Promise<PdfJs> {
  addStreamIteration();
  pdfjsPromise ??= import("pdfjs-dist/legacy/build/pdf.mjs").then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
    return pdfjs;
  }).catch((error: unknown) => {
    pdfjsPromise = null;
    throw error;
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

/** A markup annotation the PDF itself carries (a highlight, underline, strike-through, squiggle or ink stroke). */
export interface MarkupAnnotation {
  subtype: "Highlight" | "Underline" | "StrikeOut" | "Squiggly" | "Ink";
  /** Text marks: one box per line, as eight numbers (four corners) in PDF user space. */
  quads: number[][];
  /** Ink: each stroke as flat x, y pairs in PDF user space. */
  inkPaths: number[][];
  /** The mark's colour as 0–255 values, when the PDF gives one. */
  color: [number, number, number] | null;
}

const MARKUP_SUBTYPES = new Set(["Highlight", "Underline", "StrikeOut", "Squiggly", "Ink"]);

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
  /** The markup the PDF itself carries on this page (see MarkupAnnotation). */
  getMarkup(): Promise<MarkupAnnotation[]>;
  getExternalLinks(): Promise<string[]>;
  /**
   * Draws the page onto a canvas at `scale` (1 = 72 dpi). The canvas gets `pixelRatio` device
   * pixels per CSS pixel (the screen's density, so text stays sharp on Retina displays); size it
   * with CSS. Call cancel() before drawing again.
   */
  render(canvas: HTMLCanvasElement, scale: number, pixelRatio?: number): RenderHandle;
  /**
   * Draws one horizontal strip of the page (from `top`, `height` CSS pixels tall) at full screen
   * density. Big zooms are drawn as several strips, each under the browser's canvas size limit,
   * so the page stays sharp at any zoom.
   */
  renderStrip(canvas: HTMLCanvasElement, scale: number, top: number, height: number, pixelRatio?: number): RenderHandle;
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
 * The size a page is shown at, in whole CSS pixels (the width even, so a centred page never sits on a
 * half pixel). Whole pixels keep the drawing pin-sharp.
 */
/**
 * Where the baseline sits inside a text box, as a share of the font size. Boxes run from the top of
 * capitals to the bottom of descenders (0.82 above, 0.18 below), so highlights and the selection sit
 * centred on the letters instead of riding high.
 */
export const TEXT_ASCENT = 0.82;

export function pageBox(width: number, height: number, scale: number): { width: number; height: number } {
  const w = Math.max(2, Math.round((width * scale) / 2) * 2);
  return { width: w, height: Math.max(1, Math.round((height * w) / width)) };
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

/** Largest strip drawn at once, in device pixels (well under every browser's canvas limit). */
export const STRIP_PIXELS = 4_000_000;

/** How a page of `width` × `height` CSS pixels is cut into strips: their tops and heights in CSS pixels. */
export function stripsFor(width: number, height: number, pixelRatio: number): { top: number; height: number }[] {
  const rows = Math.max(1, Math.floor(STRIP_PIXELS / Math.max(1, width * pixelRatio * pixelRatio)));
  const strips: { top: number; height: number }[] = [];
  for (let top = 0; top < height; top += rows) strips.push({ top, height: Math.min(rows, height - top) });
  return strips;
}

export async function openPdf(data: ArrayBuffer | Uint8Array, signal?: AbortSignal): Promise<PdfDocument> {
  const pdfjs = await loadPdfJs();
  if (signal?.aborted) throw signal.reason ?? new DOMException("Opening the PDF was cancelled.", "AbortError");
  // PDF.js may transfer the buffer to the worker, so give it a private copy.
  const bytes = data instanceof Uint8Array ? data.slice() : new Uint8Array(data.slice(0));
  // PDF.js 6 never uses eval, so it works under the strict Content-Security-Policy the site sends.
  // Data PDF.js loads on demand, served by the app itself (scripts/copy-pdf-assets.mjs).
  // (Outside a browser, e.g. in unit tests, there is no page address and PDF.js uses its built-ins.)
  const base = typeof location === "undefined" ? null : new URL("/pdfjs/", location.href).href;
  const task = pdfjs.getDocument({
    data: bytes,
    ...(base && {
      standardFontDataUrl: `${base}standard_fonts/`,
      cMapUrl: `${base}cmaps/`,
      cMapPacked: true,
      iccUrl: `${base}iccs/`,
      wasmUrl: `${base}wasm/`,
    }),
  });
  const abort = () => { void task.destroy().catch(() => undefined); };
  signal?.addEventListener("abort", abort, { once: true });
  const doc = await task.promise.catch(async (error: unknown) => {
    if (!signal?.aborted) await task.destroy().catch(() => undefined);
    throw error;
  }).finally(() => signal?.removeEventListener("abort", abort));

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
        async getExternalLinks() {
          const annotations = await page.getAnnotations({ intent: "display" });
          return [...new Set((annotations as { subtype?: string; url?: string }[])
            .filter(({ subtype, url }) => subtype === "Link" && typeof url === "string")
            .map(({ url }) => url!))];
        },
        async getMarkup() {
          const annotations = await page.getAnnotations({ intent: "display" });
          const out: MarkupAnnotation[] = [];
          for (const a of annotations as unknown as {
            subtype?: string;
            quadPoints?: ArrayLike<number>;
            rect?: number[];
            inkLists?: ArrayLike<number>[];
            color?: ArrayLike<number>;
          }[]) {
            if (!a.subtype || !MARKUP_SUBTYPES.has(a.subtype)) continue;
            const color = a.color && a.color.length >= 3 ? ([a.color[0], a.color[1], a.color[2]] as [number, number, number]) : null;
            const subtype = a.subtype as MarkupAnnotation["subtype"];
            if (subtype === "Ink") {
              out.push({ subtype, quads: [], inkPaths: (a.inkLists ?? []).map((path) => Array.from(path)), color });
              continue;
            }
            const flat = Array.from(a.quadPoints ?? []);
            const quads: number[][] = [];
            for (let i = 0; i + 8 <= flat.length; i += 8) quads.push(flat.slice(i, i + 8));
            if (quads.length === 0 && a.rect && a.rect.length === 4) {
              const [x1, y1, x2, y2] = a.rect as [number, number, number, number];
              quads.push([x1, y2, x2, y2, x1, y1, x2, y1]);
            }
            out.push({ subtype, quads, inkPaths: [], color });
          }
          return out;
        },
        render(canvas, scale, pixelRatio = defaultPixelRatio()) {
          const viewport = page.getViewport({ scale });
          // The page is shown at a whole number of CSS pixels (see pageBox), and the canvas gets exactly
          // that many device pixels: one canvas pixel per screen pixel, so nothing is resampled or blurred.
          const box = pageBox(base.width, base.height, scale);
          const ratio = cappedPixelRatio(box.width, box.height, pixelRatio);
          const deviceWidth = Math.round(box.width * ratio);
          const deviceHeight = Math.round(box.height * ratio);
          // Drawn off screen first, then copied in one step: the page never flashes blank while zooming.
          const off = document.createElement("canvas");
          off.width = deviceWidth;
          off.height = deviceHeight;
          const offContext = off.getContext("2d", { alpha: false });
          if (!offContext) throw new Error("Canvas is not available");
          offContext.fillStyle = "#fff";
          offContext.fillRect(0, 0, deviceWidth, deviceHeight);
          const task = page.render({
            // The PDF's own markup is not drawn here: it is imported as Readie marks, so the eraser can clear it.
            annotationMode: pdfjs.AnnotationMode.DISABLE,
            canvasContext: offContext,
            viewport,
            canvas: off,
            transform: [deviceWidth / viewport.width, 0, 0, deviceHeight / viewport.height, 0, 0],
          });
          const done = task.promise.then(() => {
            canvas.width = deviceWidth;
            canvas.height = deviceHeight;
            const context = canvas.getContext("2d");
            if (!context) throw new Error("Canvas is not available");
            context.drawImage(off, 0, 0);
            off.width = 0; // free the memory at once
          });
          return { done, cancel: () => task.cancel() };
        },
        renderStrip(canvas, scale, top, height, pixelRatio = defaultPixelRatio()) {
          const viewport = page.getViewport({ scale });
          const box = pageBox(base.width, base.height, scale);
          const ratio = pixelRatio;
          const deviceWidth = Math.round(box.width * ratio);
          const deviceHeight = Math.max(1, Math.round(height * ratio));
          const sx = deviceWidth / viewport.width;
          const sy = Math.round(box.height * ratio) / viewport.height;
          const off = document.createElement("canvas");
          off.width = deviceWidth;
          off.height = deviceHeight;
          const offContext = off.getContext("2d", { alpha: false });
          if (!offContext) throw new Error("Canvas is not available");
          offContext.fillStyle = "#fff";
          offContext.fillRect(0, 0, deviceWidth, deviceHeight);
          const task = page.render({ annotationMode: pdfjs.AnnotationMode.DISABLE, canvasContext: offContext, viewport, canvas: off, transform: [sx, 0, 0, sy, 0, -Math.round(top * ratio)] });
          const done = task.promise.then(() => {
            canvas.width = deviceWidth;
            canvas.height = deviceHeight;
            canvas.getContext("2d")?.drawImage(off, 0, 0);
            off.width = 0;
          });
          return { done, cancel: () => task.cancel() };
        },
        layout(items, scale) {
          // The same whole-pixel page size the drawing uses, so text and marks line up exactly.
          const fit = pageBox(base.width, base.height, scale).width / base.width;
          const viewport = page.getViewport({ scale: fit });
          return items.map((item) => {
            const m = pdfjs.Util.transform(viewport.transform, item.transform);
            return {
              left: m[4],
              top: m[5] - Math.hypot(m[2], m[3]) * TEXT_ASCENT,
              fontSize: Math.hypot(m[2], m[3]),
              width: item.width * fit,
              rotation: Math.atan2(m[1], m[0]),
            };
          });
        },
      };
    },
    async destroy() {
      // PDF.js 6: destroying the loading task releases the document and its worker.
      await task.destroy();
    },
  };
}
