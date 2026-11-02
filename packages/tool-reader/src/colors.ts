import type { ColorTone, HighlightColor } from "@readie/storage";

/** Light fills for highlights and the marker (drawn under the ink, so text stays readable). */
export const HIGHLIGHT_COLORS: Record<HighlightColor, string> = {
  yellow: "#FCE9A6",
  orange: "#FDD9B5",
  red: "#F9C9C4",
  pink: "#F7D4DE",
  purple: "#E3D7F7",
  blue: "#CFE3F7",
  teal: "#CDEEEA",
  green: "#D2EDDF",
  gray: "#DEDEDA",
  black: "#C7C7CC",
  white: "#FFFFFF",
};

/** Strong fills: the same colors, saturated. Still under the ink, so black text stays black. */
export const STRONG_COLORS: Record<HighlightColor, string> = {
  yellow: "#FFD60A",
  orange: "#FFA24C",
  red: "#FF7468",
  pink: "#F58AB7",
  purple: "#B394F2",
  blue: "#6CB4F5",
  teal: "#4CCFC0",
  green: "#5FD38F",
  gray: "#AEAEB2",
  black: "#8E8E93",
  white: "#FFFFFF",
};

/** Ink for underlines, strike-through lines and the pen. */
export const INK_COLORS: Record<HighlightColor, string> = {
  yellow: "#E0A800",
  orange: "#E06A0E",
  red: "#D7322B",
  pink: "#D63F7A",
  purple: "#7D4CD8",
  blue: "#1F6FD1",
  teal: "#0E8A80",
  green: "#1E8E5A",
  gray: "#6E6E73",
  black: "#1D1D1F",
  white: "#FFFFFF",
};

export const ALL_COLORS = Object.keys(INK_COLORS) as HighlightColor[];
/** The hues (in rainbow order) offered in light and strong tones; black and white sit at the end of the palette. */
export const HIGHLIGHT_COLOR_NAMES = ALL_COLORS.filter((c) => c !== "black" && c !== "white");

export function fillColor(color: HighlightColor, tone: ColorTone | undefined): string {
  return tone === "strong" ? STRONG_COLORS[color] : HIGHLIGHT_COLORS[color];
}

/**
 * A color as it looks in dark mode, where the page is inverted with its hue kept: the lightness is
 * flipped (light yellow becomes deep yellow; black ink becomes white).
 */
export function darkModeColor(hex: string): string {
  if (hex.toLowerCase() === INK_COLORS.black.toLowerCase()) return "#FFFFFF";
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d !== 0) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  const L = 1 - l;
  const c = (1 - Math.abs(2 * L - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = L - c / 2;
  const [r1, g1, b1] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return "#" + [r1, g1, b1].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
}
