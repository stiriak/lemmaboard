/**
 * Curves through the recorded points, for drawing only (the saved points stay as recorded).
 *
 * A browser sends about one pen position per screen frame (iPad Safari has no coalesced
 * events). On a fast stroke the positions are then 2–5 mm apart, and joining them with straight
 * lines shows as straight pieces in curves (owner's iPad test, 2026-11-28). Zoomed in, the same
 * hand movement covers fewer mm, which is why zooming made it go away.
 *
 * Between points that are far apart, extra points are added on a *centripetal Catmull–Rom*
 * curve: a smooth curve that passes through every recorded point and, unlike the plain version,
 * never makes loops or overshoots at sharp turns (like the tip of a "v").
 */
import type { StrokePoint } from '@lemmaboard/schema';

/** Gaps longer than this (mm) get extra points. */
const MAX_GAP_MM = 0.5;
/** Distance between the extra points (mm). */
const STEP_MM = 0.25;

export function smoothPoints(points: readonly StrokePoint[]): StrokePoint[] {
  if (points.length < 3) return [...points];
  const result: StrokePoint[] = [points[0]!];
  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const gap = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    if (gap > MAX_GAP_MM) {
      // At the ends there is no neighbour: mirror the next point (keeps the end straight-ish).
      const p0 = points[i - 1] ?? mirror(p2, p1);
      const p3 = points[i + 2] ?? mirror(p1, p2);
      const steps = Math.ceil(gap / STEP_MM);
      for (let s = 1; s < steps; s++) result.push(catmullRom(p0, p1, p2, p3, s / steps));
    }
    result.push(p2);
  }
  return result;
}

/** The point `t` (0–1) of the way from p1 to p2; pressure changes evenly. */
function catmullRom(
  p0: StrokePoint,
  p1: StrokePoint,
  p2: StrokePoint,
  p3: StrokePoint,
  t: number,
): StrokePoint {
  // "Knots": how far along the curve each point is, using the square root of the distance
  // (that square root is what "centripetal" means). Tiny minimum so equal points do not divide by 0.
  const knot = (a: StrokePoint, b: StrokePoint) =>
    Math.max(1e-6, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
  const t0 = 0;
  const t1 = t0 + knot(p0, p1);
  const t2 = t1 + knot(p1, p2);
  const t3 = t2 + knot(p2, p3);
  const u = t1 + (t2 - t1) * t;

  // Barry and Goldman's way of computing it: three blends, then two, then one.
  const lerp = (a: number[], b: number[], ta: number, tb: number) => {
    const w = (u - ta) / (tb - ta);
    return [a[0]! + (b[0]! - a[0]!) * w, a[1]! + (b[1]! - a[1]!) * w];
  };
  const a1 = lerp(p0, p1, t0, t1);
  const a2 = lerp(p1, p2, t1, t2);
  const a3 = lerp(p2, p3, t2, t3);
  const b1 = lerp(a1, a2, t0, t2);
  const b2 = lerp(a2, a3, t1, t3);
  const [x, y] = lerp(b1, b2, t1, t2);
  return [x!, y!, p1[2] + (p2[2] - p1[2]) * t];
}

/** `point` mirrored through `centre`. */
function mirror(point: StrokePoint, centre: StrokePoint): StrokePoint {
  return [2 * centre[0] - point[0], 2 * centre[1] - point[1], centre[2]];
}

/**
 * Whether the pen really reported pressure. Some styluses (the owner's, for example) send the
 * same value for every point; their lines are then drawn with an even width, like a mouse,
 * instead of all being thin.
 */
export function pressureVaries(points: readonly StrokePoint[]): boolean {
  const first = points[0]?.[2];
  return points.some((point) => point[2] !== first);
}
