// The text layer is invisible text laid over the page, so that the mouse can select it. For the
// selection to land on the letters you see, each letter must sit where the PDF prints it. PDF.js
// tells us only a generic family (sans, serif or monospace), so we use a bundled font with the
// same letter widths as the common PDF fonts:
//   Arimo   = Arial and Helvetica
//   Tinos   = Times New Roman and Times
//   Cousine = Courier New and Courier
// For those fonts every letter is exactly where it is printed. Other fonts (for example TeX's
// Computer Modern) are stretched to the right total width per run of text, so they are close but
// not exact inside a long run.
import { useSyncExternalStore } from "react";
import "@fontsource/arimo/400.css";
import "@fontsource/tinos/400.css";
import "@fontsource/cousine/400.css";

export type TextFont = "sans" | "serif" | "mono";

export const TEXT_FONT_STACKS: Record<TextFont, string> = {
  sans: '"Arimo", Arial, Helvetica, sans-serif',
  serif: '"Tinos", "Times New Roman", Times, serif',
  mono: '"Cousine", "Courier New", Courier, monospace',
};

/** Which bundled font to use for a PDF font family as PDF.js reports it. */
export function textFontOf(fontFamily: string): TextFont {
  const name = fontFamily.toLowerCase();
  if (/mono|courier|consolas|typewriter/.test(name)) return "mono";
  if (/sans|arial|helvetica|verdana|calibri|tahoma|gothic/.test(name)) return "sans";
  if (/serif|times|georgia|garamond|palatino|cambria|roman|book/.test(name)) return "serif";
  return "sans";
}

let measureContext: CanvasRenderingContext2D | null = null;

/**
 * How much to stretch a text span horizontally so its letters cover the same width as the PDF's
 * text. Measured with the same font the span is drawn with.
 */
export function scaleXFor(text: string, fontSize: number, targetWidth: number, fontStack: string): number {
  if (typeof document === "undefined" || text.length === 0) return 1;
  measureContext ??= document.createElement("canvas").getContext("2d");
  if (!measureContext) return 1;
  measureContext.font = `${fontSize}px ${fontStack}`;
  const measured = measureContext.measureText(text).width;
  return measured > 0 && targetWidth > 0 ? targetWidth / measured : 1;
}

// ---- loading: measure again once a font has arrived ----
let version = 0;
let started = false;
const listeners = new Set<() => void>();

function start() {
  if (started || typeof document === "undefined" || !document.fonts) return;
  started = true;
  const changed = () => {
    version++;
    listeners.forEach((listener) => listener());
  };
  document.fonts.addEventListener("loadingdone", changed);
  void Promise.all((["Arimo", "Tinos", "Cousine"] as const).map((family) => document.fonts.load(`16px "${family}"`, "Aa")))
    .then(changed)
    .catch(() => undefined);
}

function subscribe(listener: () => void) {
  start();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** A number that changes whenever a text font finishes loading, so pages can measure their text again. */
export function useTextFontsVersion(): number {
  return useSyncExternalStore(subscribe, () => version, () => 0);
}
