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
