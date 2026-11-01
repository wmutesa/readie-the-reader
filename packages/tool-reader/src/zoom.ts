export const MIN_SCALE = 0.5;
export const MAX_SCALE = 3;
export const SCALE_STEPS: readonly number[] = [MIN_SCALE, 0.75, 1, 1.25, 1.5, 2, 2.5, MAX_SCALE];
/** Used until the window has been measured. */
export const DEFAULT_SCALE = 1.25;
/** Fit width stops here: wider than this, lines get too long to read comfortably. Zoom in for more. */
export const MAX_FIT_SCALE = 1.6;

/** The scale at which the widest page, plus the room kept for comments, exactly fills the width. */
export function fitScale(availableWidth: number, widestPage: number, reservedWidth: number): number {
  if (availableWidth <= 0 || widestPage <= 0) return DEFAULT_SCALE;
  const raw = (availableWidth - reservedWidth) / widestPage;
  // Rounded down to two decimals so the page never ends up a pixel too wide (no sideways scrollbar).
  return Math.min(MAX_FIT_SCALE, Math.max(MIN_SCALE, Math.floor(raw * 100) / 100));
}

/** The next zoom step above or below the current scale (which may sit between steps in Fit mode). */
export function stepScale(current: number, direction: 1 | -1): number {
  if (direction === 1) return SCALE_STEPS.find((s) => s > current + 0.001) ?? MAX_SCALE;
  return [...SCALE_STEPS].reverse().find((s) => s < current - 0.001) ?? MIN_SCALE;
}
