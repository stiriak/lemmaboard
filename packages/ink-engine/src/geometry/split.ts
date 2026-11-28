/**
 * The partial eraser: cuts the part of a stroke that the eraser rubbed over and keeps the rest,
 * possibly as several pieces ("−" erased in the middle becomes two short lines).
 *
 * The eraser is a circle moving along a line piece (from → to), so the area it covers is a
 * "capsule". A point of the stroke's centre line is erased when it is closer to that line piece
 * than the eraser radius plus half the stroke width (then the ink around it is under the eraser).
 * Where the stroke enters or leaves that area, the exact crossing point is searched, so the cut
 * is at the eraser's edge and not at the nearest recorded point (which can be millimetres away).
 */
import type { StrokePoint } from '@lemmaboard/schema';
import type { Point } from '../camera.ts';
import { roundPoint } from '../stroke/points.ts';
import { distanceBetweenSegments, distanceToSegment, eraserTouches, pointOf } from './hit.ts';

/** Long line pieces near the eraser are checked in steps of this length (mm). */
const STEP_MM = 0.1;

/**
 * Returns the pieces of the stroke that are left, or `null` if the eraser did not touch it.
 * An empty list means the whole stroke is erased.
 */
export function cutStroke(
  points: readonly StrokePoint[],
  width: number,
  from: Point,
  to: Point,
  radius: number,
): StrokePoint[][] | null {
  if (!eraserTouches(points, width, from, to, radius)) return null;
  const reach = radius + width / 2;
  const erased = (p: StrokePoint) => distanceToSegment(pointOf(p), from, to) <= reach;

  const pieces: StrokePoint[][] = [];
  let current: StrokePoint[] = [];
  let anyErased = false;
  const first = points[0]!;
  if (erased(first)) anyErased = true;
  else current.push(first);

  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    // Far from the eraser: the whole line piece stays.
    if (distanceBetweenSegments(pointOf(a), pointOf(b), from, to) > reach) {
      current.push(b);
      continue;
    }
    // Near it: walk along in small steps to find where it goes in and out.
    const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / STEP_MM));
    let previous = a;
    let previousErased = erased(a);
    for (let s = 1; s <= steps; s++) {
      const here = s === steps ? b : between(a, b, s / steps);
      const hereErased = erased(here);
      if (hereErased) anyErased = true;
      if (!previousErased && hereErased) {
        // Going under the eraser: the piece ends at the edge.
        current.push(edge(previous, here, erased));
        pieces.push(current);
        current = [];
      } else if (previousErased && !hereErased) {
        // Coming out: a new piece starts at the edge.
        current = [edge(here, previous, erased)];
      }
      previous = here;
      previousErased = hereErased;
    }
    if (!erased(b)) current.push(b);
  }
  if (current.length > 0) pieces.push(current);
  // Only grazed (within reach of a line piece, but no point under the eraser): unchanged.
  if (!anyErased) return null;

  // Tiny leftovers (a sliver at the eraser's edge) would show as dots: drop them.
  return pieces
    .map((piece) => piece.map(([x, y, p]) => roundPoint(x, y, p)))
    .filter((piece) => length(piece) >= width / 2);
}

/** The point `t` (0–1) of the way from a to b; pressure changes evenly. */
function between(a: StrokePoint, b: StrokePoint, t: number): StrokePoint {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** The eraser's edge between a point outside and one inside it (found by halving, 12 times). */
function edge(
  outside: StrokePoint,
  inside: StrokePoint,
  erased: (p: StrokePoint) => boolean,
): StrokePoint {
  let out = outside;
  let inn = inside;
  for (let i = 0; i < 12; i++) {
    const middle = between(out, inn, 0.5);
    if (erased(middle)) inn = middle;
    else out = middle;
  }
  return out;
}

function length(points: readonly StrokePoint[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1]);
  }
  return total;
}
