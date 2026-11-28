/**
 * The laser pointer: a bright line that follows the pen, mouse or finger and fades away about a
 * second after it was drawn. It is never saved and never in the undo history. Positions are in
 * page mm, so the trail stays on the same spot of the page while you scroll or zoom.
 */
import type { Point } from '../camera.ts';

/** How long a piece of the trail stays visible (ms). */
export const LASER_FADE_MS = 1000;

export interface LaserPoint extends Point {
  /** When it was drawn (ms, `performance.now()`). */
  time: number;
  /** True for the first point of a new line (the trail is not joined across lifts). */
  start: boolean;
}

export class LaserTrail {
  private points: LaserPoint[] = [];
  private nextIsStart = true;

  /** The pointer went down: the next point begins a new line. */
  begin(): void {
    this.nextIsStart = true;
  }

  add(point: Point, now: number): void {
    this.points.push({ ...point, time: now, start: this.nextIsStart });
    this.nextIsStart = false;
  }

  /** The points still visible at `now` (older ones are forgotten). */
  visible(now: number): readonly LaserPoint[] {
    const first = this.points.findIndex((p) => now - p.time < LASER_FADE_MS);
    if (first === -1) {
      this.points = [];
    } else if (first > 0) {
      // The oldest point left starts its line: the point before it has faded away.
      this.points = this.points.slice(first);
      this.points[0] = { ...this.points[0]!, start: true };
    }
    return this.points;
  }

  /** How strongly a piece drawn at `time` still shows at `now` (1 = new, 0 = gone). */
  static strength(time: number, now: number): number {
    return Math.max(0, 1 - (now - time) / LASER_FADE_MS);
  }
}
