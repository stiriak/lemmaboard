/**
 * When two fingers start a scroll or a zoom (spec, feature 1: gestures only count when the
 * contacts "move deliberately"). Until then they may be a tap, a resting hand or a wobble,
 * and the page stays still. One finger scrolls at once: waiting for it to move felt slow on
 * the owner's iPad (test 2, 2026-11-29), and palm rejection takes it back if it was the hand.
 */
import type { Point } from '../camera.ts';
import { TAP_SLOP_PX } from './finger-taps.ts';

/**
 * How far two fingers must move (CSS px) before they scroll or zoom. The same as a tap's
 * allowed wobble: a finger that moved less may still be a tap.
 */
export const GESTURE_MIN_PX = TAP_SLOP_PX;

/**
 * Whether the fingers moved deliberately from `starts` to `now` (same fingers, same order):
 * - one finger: always (it scrolls at once);
 * - two fingers, zoom: the distance between them changed by at least `GESTURE_MIN_PX`;
 * - two fingers, scroll: their middle moved at least `GESTURE_MIN_PX`, and both fingers moved
 *   in roughly the same direction (less than 90° apart), not one finger alone.
 */
export function isDeliberate(starts: readonly Point[], now: readonly Point[]): boolean {
  if (starts.length === 1 && now.length === 1) return true;
  if (starts.length !== 2 || now.length !== 2) return false;
  const [a0, b0] = starts as [Point, Point];
  const [a1, b1] = now as [Point, Point];
  if (Math.abs(distance(a1, b1) - distance(a0, b0)) >= GESTURE_MIN_PX) return true;

  const moveA = { x: a1.x - a0.x, y: a1.y - a0.y };
  const moveB = { x: b1.x - b0.x, y: b1.y - b0.y };
  const middleMoved = Math.hypot((moveA.x + moveB.x) / 2, (moveA.y + moveB.y) / 2);
  const bothMoved =
    Math.hypot(moveA.x, moveA.y) >= GESTURE_MIN_PX / 2 &&
    Math.hypot(moveB.x, moveB.y) >= GESTURE_MIN_PX / 2;
  const sameWay = moveA.x * moveB.x + moveA.y * moveB.y > 0;
  return middleMoved >= GESTURE_MIN_PX && bothMoved && sameWay;
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
