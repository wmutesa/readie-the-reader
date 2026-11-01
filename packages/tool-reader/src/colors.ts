import type { HighlightColor } from "@prime/storage";

/** Soft fills for highlights and the marker (drawn under the ink, so text stays readable). */
export const HIGHLIGHT_COLORS: Record<HighlightColor, string> = {
  yellow: "#FCE9A6",
  blue: "#CFE3F7",
  pink: "#F7D4DE",
  green: "#D2EDDF",
  orange: "#FDD9B5",
  purple: "#E3D7F7",
  red: "#F9C9C4",
  gray: "#DEDEDA",
};

/** Stronger tones of the same colors, for underlines, strike-through lines and pen ink. */
export const INK_COLORS: Record<HighlightColor, string> = {
  yellow: "#E0A800",
  blue: "#1F6FD1",
  pink: "#D63F7A",
  green: "#1E8E5A",
  orange: "#E06A0E",
  purple: "#7D4CD8",
  red: "#D7322B",
  gray: "#5E5E5B",
};

export const HIGHLIGHT_COLOR_NAMES = Object.keys(HIGHLIGHT_COLORS) as HighlightColor[];
