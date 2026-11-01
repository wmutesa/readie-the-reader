import type { DrawingTool, HighlightColor, MarkupStyle } from "@prime/storage";
import { HIGHLIGHT_COLOR_NAMES } from "./colors";
import { oneOf } from "./prefs";

/**
 * What a drag on the page does:
 *   select     – select text (then choose from the bar)
 *   highlight, underline, strike – mark the dragged text straight away
 *   pen, marker – draw freehand
 *   eraser     – rub out pen and marker strokes
 */
export type Tool = "select" | MarkupStyle | DrawingTool | "eraser";

export const TOOLS: readonly Tool[] = ["select", "highlight", "underline", "strike", "pen", "marker", "eraser"];
export const isTool = oneOf<Tool>(...TOOLS);
export const isColor = oneOf<HighlightColor>(...HIGHLIGHT_COLOR_NAMES);

export const isMarkupTool = (tool: Tool): tool is MarkupStyle => tool === "highlight" || tool === "underline" || tool === "strike";
export const isDrawingTool = (tool: Tool): tool is DrawingTool => tool === "pen" || tool === "marker";

/** Stroke widths in PDF points. */
export const STROKE_WIDTH: Record<DrawingTool, number> = { pen: 1.6, marker: 12 };
