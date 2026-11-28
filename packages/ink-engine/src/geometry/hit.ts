/**
 * Small geometry helpers for tools that touch strokes (the eraser now, the lasso later).
 * Everything is in page millimetres.
 */
import type { StrokePoint } from '@lemmaboard/schema';
import type { Point } from '../camera.ts';

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The box around some points, made bigger by `margin` on every side. */
export function boxAround(points: readonly (readonly number[])[], margin = 0): Box {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const [x, y] of points) {
    left = Math.min(left, x!);
    top = Math.min(top, y!);
    right = Math.max(right, x!);
    bottom = Math.max(bottom, y!);
  }
  return { left: left - margin, top: top - margin, right: right + margin, bottom: bottom + margin };
}

export function boxesOverlap(a: Box, b: Box): boolean {
  return a.left <= b.right && b.left <= a.right && a.top <= b.bottom && b.top <= a.bottom;
}

/** Shortest distance from point `p` to the line piece from `a` to `b`. */
export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  // Where along a→b the closest point is (0 = at a, 1 = at b), kept within the piece.
  const t =
    lengthSquared === 0
      ? 0
      : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Shortest distance between the line pieces a→b and c→d (0 when they cross). */
export function distanceBetweenSegments(a: Point, b: Point, c: Point, d: Point): number {
  if (segmentsCross(a, b, c, d)) return 0;
  return Math.min(
    distanceToSegment(a, c, d),
    distanceToSegment(b, c, d),
    distanceToSegment(c, a, b),
    distanceToSegment(d, a, b),
  );
}

function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
  // Each piece's ends lie on different sides of the other piece's line.
  const side = (p: Point, q: Point, r: Point) =>
    (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const d1 = side(c, d, a);
  const d2 = side(c, d, b);
  const d3 = side(a, b, c);
  const d4 = side(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

export const pointOf = (p: StrokePoint | readonly number[]): Point => ({ x: p[0]!, y: p[1]! });

/**
 * Does an eraser moving from `from` to `to` (a circle of `radius` mm) touch the stroke?
 * The stroke's ink reaches half its width beyond its centre line, so that counts too.
 */
export function eraserTouches(
  points: readonly StrokePoint[],
  width: number,
  from: Point,
  to: Point,
  radius: number,
): boolean {
  const reach = radius + width / 2;
  const eraserBox = boxAround(
    [
      [from.x, from.y],
      [to.x, to.y],
    ],
    reach,
  );
  if (!boxesOverlap(boxAround(points), eraserBox)) return false;
  if (points.length === 1) return distanceToSegment(pointOf(points[0]!), from, to) <= reach;
  for (let i = 1; i < points.length; i++) {
    const a = pointOf(points[i - 1]!);
    const b = pointOf(points[i]!);
    if (distanceBetweenSegments(a, b, from, to) <= reach) return true;
  }
  return false;
}
