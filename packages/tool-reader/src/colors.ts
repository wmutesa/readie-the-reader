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
