// Freehand ink (pen and marker). Points are in PDF points, so a stroke stays put at any zoom.

export type Point = [number, number];

/** Drops points closer than `minGap` to the previous kept point (hand jitter), keeping the last one. */
export function thinPoints(points: readonly Point[], minGap = 0.6): Point[] {
  const kept: Point[] = [];
  for (const p of points) {
    const last = kept[kept.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= minGap) kept.push(p);
  }
  const final = points[points.length - 1];
  if (final && kept[kept.length - 1] !== final && kept.length > 0) kept.push(final);
  return kept;
}

const r = (n: number) => Math.round(n * 100) / 100;

/** A smooth SVG path through the points (quadratic curves between midpoints). */
export function pathFromPoints(points: readonly Point[]): string {
  const [first, ...rest] = points;
  if (!first) return "";
  if (rest.length === 0) return `M ${r(first[0])} ${r(first[1])} l 0.01 0`; // a dot
  let d = `M ${r(first[0])} ${r(first[1])}`;
  for (let i = 0; i < rest.length - 1; i++) {
    const p = rest[i]!;
    const next = rest[i + 1]!;
    d += ` Q ${r(p[0])} ${r(p[1])} ${r((p[0] + next[0]) / 2)} ${r((p[1] + next[1]) / 2)}`;
  }
  const last = rest[rest.length - 1]!;
  return `${d} L ${r(last[0])} ${r(last[1])}`;
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** Whether a point touches a stroke of the given width (plus a little slack for the eraser). */
export function touchesStroke(p: Point, points: readonly Point[], width: number, slack = 3): boolean {
  const reach = width / 2 + slack;
  if (points.length === 1) return Math.hypot(p[0] - points[0]![0], p[1] - points[0]![1]) <= reach;
  for (let i = 0; i < points.length - 1; i++) {
    if (distanceToSegment(p, points[i]!, points[i + 1]!) <= reach) return true;
  }
  return false;
}

/**
 * Erases the part of a stroke within `radius` of `center` (as a real eraser would) and returns what is
 * left, as separate pieces. An empty list means the whole stroke is gone; one piece equal in length to
 * the input means nothing was touched.
 */
export function eraseFromStroke(points: readonly Point[], center: Point, radius: number): Point[][] {
  const pieces: Point[][] = [];
  let current: Point[] = [];
  for (const p of points) {
    if (Math.hypot(p[0] - center[0], p[1] - center[1]) <= radius) {
      if (current.length > 0) pieces.push(current);
      current = [];
    } else current.push(p);
  }
  if (current.length > 0) pieces.push(current);
  // A single point left on its own is a speck, not a stroke.
  return pieces.filter((piece) => piece.length > 1);
}

/** Adds points along long segments, so the eraser can cut a stroke between widely spaced points. */
export function densify(points: readonly Point[], step = 1.5): Point[] {
  const out: Point[] = [];
  points.forEach((p, i) => {
    const prev = points[i - 1];
    if (prev) {
      const gap = Math.hypot(p[0] - prev[0], p[1] - prev[1]);
      const n = Math.floor(gap / step);
      for (let k = 1; k < n; k++) out.push([prev[0] + ((p[0] - prev[0]) * k) / n, prev[1] + ((p[1] - prev[1]) * k) / n]);
    }
    out.push(p);
  });
  return out;
}
