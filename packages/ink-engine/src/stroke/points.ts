/**
 * Recording the points of a stroke. Points are kept small: rounded to 0.01 mm (finer than any
 * screen or printer shows) with pressure to three decimals, and points that are almost on top
 * of the previous one are skipped. This keeps a page of handwriting to a few hundred KB.
 */
import type { StrokePoint } from '@lemmaboard/schema';

/** Points closer than this to the previous one are skipped (in mm, at most). */
export const MAX_MIN_DISTANCE_MM = 0.1;

/** Pressure stored for mouse and finger strokes, which have none. */
export const NO_PRESSURE = 0.5;

export function roundPoint(x: number, y: number, pressure: number): StrokePoint {
  const p = Math.min(1, Math.max(0, pressure));
  return [round(x, 100), round(y, 100), round(p, 1000)];
}

function round(value: number, factor: number): number {
  // `+ 0` turns -0 into 0, so JSON never shows "-0".
  return Math.round(value * factor) / factor + 0;
}

/**
 * The smallest distance between stored points, for the current zoom: half a screen pixel,
 * but never more than 0.1 mm. Zoomed far in, small movements still count; zoomed out, a
 * shaking hand does not add hundreds of points.
 */
export function minDistanceFor(pixelsPerMm: number): number {
  return Math.min(MAX_MIN_DISTANCE_MM, 0.5 / pixelsPerMm);
}

/**
 * Adds a point to the stroke unless it is too close to the last one. The first point is
 * always kept. Returns true when the point was added.
 */
export function appendPoint(
  points: StrokePoint[],
  point: StrokePoint,
  minDistance: number,
): boolean {
  const last = points.at(-1);
  if (last && Math.hypot(point[0] - last[0], point[1] - last[1]) < minDistance) return false;
  points.push(point);
  return true;
}

/**
 * At the end of a stroke the pen's last position is kept even if it was close to the previous
 * point, so the line ends exactly where the pen was lifted.
 */
export function finishPoints(points: StrokePoint[], lastSeen: StrokePoint | null): void {
  const last = points.at(-1);
  if (!lastSeen || !last) return;
  if (last[0] !== lastSeen[0] || last[1] !== lastSeen[1]) points.push(lastSeen);
}
