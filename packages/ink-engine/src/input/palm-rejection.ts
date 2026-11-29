/**
 * Palm rejection (spec, feature 1): decides which touches may reach the input router at all.
 * It sits between the browser's events and the router, and passes on, holds back or drops
 * each touch. Pens and mice always pass.
 *
 * The rules, checked in this order when a touch comes down:
 * 1. **Palm-sized:** a contact bigger than the palm size is ignored, in every mode, also for
 *    gestures. Also when it grows that big later (a palm settles onto the glass).
 * 2. **Pen is down:** touches that start while the pen writes are ignored.
 * 3. **Writing hand:** while the pen writes, and for a moment after it lifts (the hand stays on
 *    the glass between words), touches on the writing-hand side of the pen tip and below it
 *    are ignored.
 * 4. **Hand before pen** (pen-first mode only, not with "Draw with finger"): a new touch is
 *    held back for a moment. If the pen comes down meanwhile, the touch was the hand and is
 *    dropped completely. If not, everything it did is passed on in order, a moment late.
 *
 * Pure logic with its own clock, so it is tested with made-up event sequences. The caller
 * calls `release()` at `nextReleaseAt()` (input-pipeline.ts uses a timer).
 */
import type { Point } from '../camera.ts';
import type { PointerSample } from './input-router.ts';

export interface PalmSettings {
  /** Pen-first mode is on (the app works out "automatic": on once a pen was used). */
  penFirst: boolean;
  /** "Draw with finger" (finger drawing mode): the timing rule is off, the size rule stays. */
  fingerDraws: boolean;
  /** How long a new touch is held back in pen-first mode (ms). */
  holdBackMs: number;
  /** Contacts bigger than this (width or height, CSS px) are a palm. */
  palmSizePx: number;
  writingHandZone: boolean;
  handedness: 'right' | 'left';
}

/** The standard values. A fingertip on the owner's iPad reports 63 × 63 px (2026-11-29). */
export const PALM_DEFAULTS = {
  holdBackMs: 120,
  palmSizePx: 120,
  writingHandZone: true,
} as const;

/** The writing-hand zone stays this long after the pen lifts (ms). */
export const HAND_ZONE_LINGER_MS = 1500;
/** The zone starts this far (CSS px) beside and above the pen tip: a hand is not a point. */
export const HAND_ZONE_MARGIN_PX = 40;

export type PalmRule = 'palm-sized' | 'pen is down' | 'writing hand' | 'hand before pen';

/** An event the router should handle, in the order the browser sent them. */
export type GateEvent =
  | { type: 'down'; sample: PointerSample }
  | { type: 'move'; samples: PointerSample[] }
  | { type: 'up'; id: number }
  | { type: 'cancel'; id: number };

export interface GateResult {
  /** Pass these on to the router, in this order. */
  forward: GateEvent[];
  /** A touch that was just held back (for the debug overlay). */
  held?: number;
  /** Touches that were just rejected, and by which rule (for the debug overlay). */
  rejected: { id: number; rule: PalmRule }[];
}

export class PalmRejection {
  private settings: PalmSettings;
  private readonly now: () => number;

  /** Touches ignored until they are lifted, with the rule that rejected them. */
  private readonly rejected = new Map<number, PalmRule>();
  /** Touches passed on to the router that are still down. */
  private readonly passed = new Set<number>();
  /** The held-back touches still down, and all their events waiting, in order. */
  private readonly heldDown = new Set<number>();
  private queue: GateEvent[] = [];
  private releaseAt: number | null = null;

  /** The pen that is down, and where the pen tip was last (for the writing-hand zone). */
  private penId: number | null = null;
  private penTip: Point | null = null;
  private penUpAt = -Infinity;

  constructor(settings: PalmSettings, now: () => number) {
    this.settings = settings;
    this.now = now;
  }

  update(settings: Partial<PalmSettings>): void {
    this.settings = { ...this.settings, ...settings };
  }

  /** When `release()` should be called next (ms, same clock), or null when nothing is held. */
  nextReleaseAt(): number | null {
    return this.releaseAt;
  }

  /** Passes on the held-back touches whose time has come (the pen did not come). */
  release(): GateResult {
    if (this.releaseAt === null || this.now() < this.releaseAt) return result();
    const forward = this.queue;
    this.heldDown.forEach((id) => this.passed.add(id));
    this.heldDown.clear();
    this.queue = [];
    this.releaseAt = null;
    return result(forward);
  }

  down(sample: PointerSample): GateResult {
    const due = this.release();
    const add = (next: GateResult) => merge(due, next);
    if (sample.kind === 'pen') {
      this.penId = sample.id;
      this.penTip = { x: sample.x, y: sample.y };
      return add(this.dropHeld({ type: 'down', sample }));
    }
    if (sample.kind !== 'touch') return add(result([{ type: 'down', sample }]));

    const rule = this.ruleFor(sample);
    if (rule) {
      this.rejected.set(sample.id, rule);
      return add(result([], [{ id: sample.id, rule }]));
    }
    if (this.settings.penFirst && !this.settings.fingerDraws && this.settings.holdBackMs > 0) {
      this.heldDown.add(sample.id);
      this.queue.push({ type: 'down', sample });
      // One group: every touch of it waits its full time, and all are passed on together
      // (so the fingers of a two-finger tap reach the router as they happened).
      this.releaseAt = Math.max(this.releaseAt ?? 0, this.now() + this.settings.holdBackMs);
      return { ...add(result()), held: sample.id };
    }
    this.passed.add(sample.id);
    return add(result([{ type: 'down', sample }]));
  }

  /** `samples` all belong to one pointer, the newest last. */
  move(samples: PointerSample[]): GateResult {
    const due = this.release();
    const latest = samples.at(-1);
    if (!latest) return due;
    const { id } = latest;
    if (id === this.penId) this.penTip = { x: latest.x, y: latest.y };
    if (this.rejected.has(id)) return due;
    if (latest.kind === 'touch' && samples.some((s) => this.palmSized(s))) {
      return merge(due, this.rejectLater(id));
    }
    if (this.heldDown.has(id)) {
      this.queue.push({ type: 'move', samples });
      return due;
    }
    return merge(due, result([{ type: 'move', samples }]));
  }

  up(id: number): GateResult {
    return this.lifted(id, 'up');
  }

  /** The browser took the pointer away. */
  cancel(id: number): GateResult {
    return this.lifted(id, 'cancel');
  }

  private lifted(id: number, type: 'up' | 'cancel'): GateResult {
    const due = this.release();
    if (id === this.penId) {
      this.penId = null;
      this.penUpAt = this.now();
    }
    if (this.rejected.delete(id)) return due;
    if (this.heldDown.delete(id)) {
      // Lifted while held back: it still waits, in case the pen comes (a hand brushing by).
      this.queue.push({ type, id });
      return due;
    }
    this.passed.delete(id);
    return merge(due, result([{ type, id }]));
  }

  private ruleFor(sample: PointerSample): PalmRule | null {
    if (this.palmSized(sample)) return 'palm-sized';
    if (this.penId !== null) return 'pen is down';
    if (this.inWritingHandZone(sample)) return 'writing hand';
    return null;
  }

  private palmSized(sample: PointerSample): boolean {
    return Math.max(sample.width, sample.height) > this.settings.palmSizePx;
  }

  private inWritingHandZone(at: Point): boolean {
    const tip = this.penTip;
    if (!this.settings.writingHandZone || !tip) return false;
    const penActive = this.penId !== null || this.now() - this.penUpAt < HAND_ZONE_LINGER_MS;
    if (!penActive) return false;
    const below = at.y > tip.y - HAND_ZONE_MARGIN_PX;
    const handSide =
      this.settings.handedness === 'right'
        ? at.x > tip.x - HAND_ZONE_MARGIN_PX
        : at.x < tip.x + HAND_ZONE_MARGIN_PX;
    return below && handSide;
  }

  /** The pen came down: every held-back touch was the hand. */
  private dropHeld(penDown: GateEvent): GateResult {
    const rejected = [...this.heldDown].map((id) => ({ id, rule: 'hand before pen' as const }));
    rejected.forEach(({ id, rule }) => this.rejected.set(id, rule));
    this.heldDown.clear();
    this.queue = [];
    this.releaseAt = null;
    return result([penDown], rejected);
  }

  /** A touch grew to palm size: it is rejected from now on (the router drops what it began). */
  private rejectLater(id: number): GateResult {
    const rule = 'palm-sized' as const;
    this.rejected.set(id, rule);
    if (this.heldDown.delete(id)) {
      this.queue = this.queue.filter((event) => eventId(event) !== id);
      if (this.heldDown.size === 0 && this.queue.length === 0) this.releaseAt = null;
      return result([], [{ id, rule }]);
    }
    const forward: GateEvent[] = this.passed.delete(id) ? [{ type: 'cancel', id }] : [];
    return result(forward, [{ id, rule }]);
  }
}

function result(forward: GateEvent[] = [], rejected: GateResult['rejected'] = []): GateResult {
  return { forward, rejected };
}

function merge(a: GateResult, b: GateResult): GateResult {
  const merged: GateResult = {
    forward: [...a.forward, ...b.forward],
    rejected: [...a.rejected, ...b.rejected],
  };
  const held = b.held ?? a.held;
  if (held !== undefined) merged.held = held;
  return merged;
}

function eventId(event: GateEvent): number {
  switch (event.type) {
    case 'down':
      return event.sample.id;
    case 'move':
      return event.samples[0]!.id;
    default:
      return event.id;
  }
}
