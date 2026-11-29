/**
 * Finger taps on tablets (spec, feature 1): two fingers tapped together = undo, three = redo.
 *
 * A tap starts with the first finger that touches the screen and ends when the last one is
 * lifted. It counts only when all of this is true:
 * - two or three fingers were on the screen at the same time (the most at once decides),
 * - all of them were lifted again quickly (a long press is not a tap),
 * - no finger moved more than a few pixels (a pinch or a scroll is not a tap),
 * - the pen did not touch the screen meanwhile, and the browser did not cancel a finger.
 *
 * Fingers are only counted here; whether they also pan or zoom is the input router's business
 * (tiny movements within a tap pan by a pixel or two, which nobody notices).
 */
import type { Point } from '../camera.ts';

/** All fingers lifted within this time after the first one touched (ms). */
export const TAP_MAX_MS = 350;
/** A finger that moved further than this (CSS px) makes it a gesture, not a tap. */
export const TAP_SLOP_PX = 10;

export type TapResult = 'undo' | 'redo' | null;

interface Tap {
  start: number;
  /** Where each finger of the tap touched down. */
  starts: Map<number, Point>;
  /** The fingers still on the screen. */
  down: Set<number>;
  /** The most fingers on the screen at once. */
  most: number;
  /** Something happened that makes it no tap (moved, too long, pen, cancelled). */
  spoiled: boolean;
}

export class FingerTaps {
  private tap: Tap | null = null;
  private readonly now: () => number;

  /** `now` gives the time in ms (tests pass their own clock). */
  constructor(now: () => number) {
    this.now = now;
  }

  fingerDown(id: number, at: Point): void {
    if (!this.tap) {
      this.tap = { start: this.now(), starts: new Map(), down: new Set(), most: 0, spoiled: false };
    }
    this.tap.starts.set(id, at);
    this.tap.down.add(id);
    this.tap.most = Math.max(this.tap.most, this.tap.down.size);
  }

  fingerMoved(id: number, at: Point): void {
    const start = this.tap?.starts.get(id);
    if (!start) return;
    if (Math.hypot(at.x - start.x, at.y - start.y) > TAP_SLOP_PX) this.tap!.spoiled = true;
  }

  /** The pen touched the screen: the fingers belong to a resting hand, not a tap. */
  penDown(): void {
    if (this.tap) this.tap.spoiled = true;
  }

  /** A finger was lifted (or cancelled by the browser). Returns what the tap means, if done. */
  fingerUp(id: number, cancelled: boolean): TapResult {
    const tap = this.tap;
    if (!tap?.down.has(id)) return null;
    tap.down.delete(id);
    if (cancelled) tap.spoiled = true;
    if (tap.down.size > 0) return null;
    this.tap = null;
    if (tap.spoiled || this.now() - tap.start > TAP_MAX_MS) return null;
    return tap.most === 2 ? 'undo' : tap.most === 3 ? 'redo' : null;
  }
}
