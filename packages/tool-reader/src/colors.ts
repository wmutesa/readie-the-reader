import type { ColorTone, HighlightColor } from "@prime/storage";

/** Light fills for highlights and the marker (drawn under the ink, so text stays readable). */
export const HIGHLIGHT_COLORS: Record<HighlightColor, string> = {
  yellow: "#FCE9A6",
  blue: "#CFE3F7",
  pink: "#F7D4DE",
  green: "#D2EDDF",
  orange: "#FDD9B5",
  purple: "#E3D7F7",
  red: "#F9C9C4",
  gray: "#DEDEDA",
  black: "#C7C7CC",
};

/** Strong fills: the same colors, saturated. Still under the ink, so black text stays black. */
export const STRONG_COLORS: Record<HighlightColor, string> = {
  yellow: "#FFD60A",
  blue: "#6CB4F5",
  pink: "#F58AB7",
  green: "#5FD38F",
  orange: "#FFA24C",
  purple: "#B394F2",
  red: "#FF7468",
  gray: "#AEAEB2",
  black: "#8E8E93",
};

/** Ink for underlines, strike-through lines and the pen. */
export const INK_COLORS: Record<HighlightColor, string> = {
  yellow: "#E0A800",
  blue: "#1F6FD1",
  pink: "#D63F7A",
  green: "#1E8E5A",
  orange: "#E06A0E",
  purple: "#7D4CD8",
  red: "#D7322B",
  gray: "#6E6E73",
  black: "#1D1D1F",
};

export const ALL_COLORS = Object.keys(INK_COLORS) as HighlightColor[];
/** Colors offered for highlights (black would hide the text, so it is for lines and the pen). */
export const HIGHLIGHT_COLOR_NAMES = ALL_COLORS.filter((c) => c !== "black");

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
