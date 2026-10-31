import type { HighlightColor } from "@prime/storage";

/** The four highlight colors. They carry no meaning. */
export const HIGHLIGHT_COLORS: Record<HighlightColor, string> = {
  yellow: "#FCE9A6",
  blue: "#CFE3F7",
  pink: "#F7D4DE",
  green: "#D2EDDF",
};

export const HIGHLIGHT_COLOR_NAMES = Object.keys(HIGHLIGHT_COLORS) as HighlightColor[];
