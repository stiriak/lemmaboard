/**
 * Small geometry helpers for paper patterns: boxes and families of parallel lines,
 * all in millimetres.
 */

/** An axis-aligned box. `left < right`, `top < bottom` (y grows downwards, as on screen). */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** The overlap of two boxes, or null when they do not overlap. */
export function intersect(a: Box, b: Box): Box | null {
  const box = {
    left: Math.max(a.left, b.left),
    top: Math.max(a.top, b.top),
    right: Math.min(a.right, b.right),
    bottom: Math.min(a.bottom, b.bottom),
  };
  return box.left < box.right && box.top < box.bottom ? box : null;
}

/**
 * The line numbers `k` of a family of parallel lines that cross the box. Line k is the set of
 * points p with `p · normal = k * spacing`; the direction of the lines is `angle` degrees
 * from the x-axis (0 = horizontal, 90 = vertical).
 */
export function lineNumbers(
  angle: number,
  spacing: number,
  box: Box,
): { first: number; last: number } {
  const normal = normalOf(angle);
  const corners = [
    [box.left, box.top],
    [box.right, box.top],
    [box.left, box.bottom],
    [box.right, box.bottom],
  ] as const;
  const values = corners.map(([x, y]) => x * normal.x + y * normal.y);
  return {
    first: Math.ceil(Math.min(...values) / spacing - 1e-9),
    last: Math.floor(Math.max(...values) / spacing + 1e-9),
  };
}

/** Line number `k` of the family (see `lineNumbers`), cut to the box; null if it misses it. */
export function familyLine(angle: number, spacing: number, k: number, box: Box): Segment | null {
  const normal = normalOf(angle);
  const radians = (angle * Math.PI) / 180;
  const direction = { x: clean(Math.cos(radians)), y: clean(Math.sin(radians)) };
  const origin = { x: normal.x * k * spacing, y: normal.y * k * spacing };
  const segment = clipLine(origin, direction, box);
  // A line that only touches a corner of the box is a single point: nothing to draw.
  if (!segment || Math.hypot(segment.x2 - segment.x1, segment.y2 - segment.y1) < 1e-6) return null;
  return segment;
}

function normalOf(angle: number) {
  const radians = (angle * Math.PI) / 180;
  return { x: clean(-Math.sin(radians)), y: clean(Math.cos(radians)) };
}

/** cos(90°) is 6e-17 in floating point, not 0; make it 0 so vertical lines are exactly vertical. */
function clean(value: number): number {
  return Math.abs(value) < 1e-12 ? 0 : value;
}

/**
 * Cuts the endless line `origin + t * direction` to the box (Liang–Barsky: narrow down the
 * range of t one box edge at a time).
 */
function clipLine(
  origin: { x: number; y: number },
  direction: { x: number; y: number },
  box: Box,
): Segment | null {
  let tMin = -Infinity;
  let tMax = Infinity;
  const edges: [number, number, number, number][] = [
    // [start, step, low edge, high edge] for x, then for y
    [origin.x, direction.x, box.left, box.right],
    [origin.y, direction.y, box.top, box.bottom],
  ];
  for (const [start, step, low, high] of edges) {
    if (Math.abs(step) < 1e-12) {
      if (start < low - 1e-9 || start > high + 1e-9) return null;
      continue;
    }
    const t1 = (low - start) / step;
    const t2 = (high - start) / step;
    tMin = Math.max(tMin, Math.min(t1, t2));
    tMax = Math.min(tMax, Math.max(t1, t2));
  }
  if (tMin > tMax) return null;
  return {
    x1: origin.x + tMin * direction.x,
    y1: origin.y + tMin * direction.y,
    x2: origin.x + tMax * direction.x,
    y2: origin.y + tMax * direction.y,
  };
}
