/**
 * Palm rejection (spec, feature 1): decides which touches may reach the input router at all.
 * It sits between the browser's events and the router, and passes on or drops each touch.
 * Pens and mice always pass.
 *
 * The rules, checked in this order when a touch comes down:
 * 1. **Palm-sized:** a contact bigger than the palm size is ignored, in every mode, also for
 *    gestures. Also when it grows that big later (a palm settles onto the glass).
 * 2. **Pen is down:** touches that start while the pen writes are ignored.
 * 3. **Writing hand:** while the pen writes, and for a moment after it lifts (the hand stays on
 *    the glass between letters), touches on the writing-hand side of the pen tip and below it
 *    are ignored.
 * 4. **Hand before pen** (pen-first mode only, not with "Draw with finger"): a new touch acts
 *    at once (scrolls, zooms), but is *on probation* for a moment. If the pen comes down
 *    meanwhile, the touch was the hand: it is dropped, and what it did is taken back (the
 *    page jumps back to where it was).
 *
 * Rule 4 first held touches back until the moment was over; the owner's iPad test 2 found that
 * delay noticeable (2026-11-29), so touches now act at once and are taken back if needed.
 *
 * Pure logic with its own clock, so it is tested with made-up event sequences.
 */
import type { Point } from '../camera.ts';
import type { PointerSample } from './input-router.ts';

export interface PalmSettings {
  /** Pen-first mode is on (the app works out "automatic": on once a pen was used). */
  penFirst: boolean;
  /** "Draw with finger" (finger drawing mode): the timing rule is off, the size rule stays. */
  fingerDraws: boolean;
  /** In pen-first mode, a pen within this time after a touch takes the touch back (ms). */
  takeBackMs: number;
  /** Contacts bigger than this (width or height, CSS px) are a palm. */
  palmSizePx: number;
  writingHandZone: boolean;
  /** How long the writing-hand zone stays after the pen lifts (ms). */
  handZoneMs: number;
  handedness: 'right' | 'left';
}

/** The standard values. A fingertip on the owner's iPad reports 63 × 63 px (2026-11-29). */
export const PALM_DEFAULTS = {
  takeBackMs: 120,
  palmSizePx: 120,
  writingHandZone: true,
  handZoneMs: 300, // 1.5 s, then 0.5 s felt too long on the owner's iPad (tests 2 and 2b)
} as const;

/** The zone starts this far (CSS px) beside and above the pen tip: a hand is not a point. */
export const HAND_ZONE_MARGIN_PX = 40;

export type PalmRule = 'palm-sized' | 'pen is down' | 'writing hand' | 'hand before pen';

/** An event the router should handle. */
export type GateEvent =
  | { type: 'down'; sample: PointerSample }
  | { type: 'move'; samples: PointerSample[] }
  | { type: 'up'; id: number }
  | { type: 'cancel'; id: number };

export interface GateResult {
  /** Pass these on to the router, in this order. */
  forward: GateEvent[];
  /** Touches that were just rejected, and by which rule (for the debug overlay). */
  rejected: { id: number; rule: PalmRule }[];
  /**
   * `start`: a new probation began; remember the view as it is now (before `forward`).
   * `take back`: the touches on probation were the hand; go back to the remembered view
   * (after the router has been told to cancel them).
   */
  probation?: 'start' | 'take back';
}

export class PalmRejection {
  private settings: PalmSettings;
  private readonly now: () => number;

  /** Touches ignored until they are lifted, with the rule that rejected them. */
  private readonly rejected = new Map<number, PalmRule>();
  /** Touches passed on to the router that are still down. */
  private readonly passed = new Set<number>();
  /** The touches of the current probation (all that came down before it ended). */
  private readonly onProbation = new Set<number>();
  private probationEnds = -Infinity;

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

  down(sample: PointerSample): GateResult {
    if (sample.kind === 'pen') {
      this.penId = sample.id;
      this.penTip = { x: sample.x, y: sample.y };
      return this.penDown(sample);
    }
    if (sample.kind !== 'touch') return { forward: [{ type: 'down', sample }], rejected: [] };

    const rule = this.ruleFor(sample);
    if (rule) {
      this.rejected.set(sample.id, rule);
      return { forward: [], rejected: [{ id: sample.id, rule }] };
    }
    this.passed.add(sample.id);
    const result: GateResult = { forward: [{ type: 'down', sample }], rejected: [] };
    if (this.settings.penFirst && !this.settings.fingerDraws && this.settings.takeBackMs > 0) {
      if (this.now() >= this.probationEnds) {
        this.onProbation.clear();
        result.probation = 'start';
      }
      // One probation for touches that come down close together: all are taken back together.
      this.onProbation.add(sample.id);
      this.probationEnds = this.now() + this.settings.takeBackMs;
    }
    return result;
  }

  /** `samples` all belong to one pointer, the newest last. */
  move(samples: PointerSample[]): GateResult {
    const latest = samples.at(-1);
    if (!latest) return { forward: [], rejected: [] };
    const { id } = latest;
    if (id === this.penId) this.penTip = { x: latest.x, y: latest.y };
    if (this.rejected.has(id)) return { forward: [], rejected: [] };
    if (latest.kind === 'touch' && samples.some((s) => this.palmSized(s))) {
      // It grew to palm size: rejected from now on (the router drops what it began).
      const rule = 'palm-sized' as const;
      this.rejected.set(id, rule);
      const forward: GateEvent[] = this.passed.delete(id) ? [{ type: 'cancel', id }] : [];
      return { forward, rejected: [{ id, rule }] };
    }
    return { forward: [{ type: 'move', samples }], rejected: [] };
  }

  up(id: number): GateResult {
    return this.lifted(id, 'up');
  }

  /** The browser took the pointer away. */
  cancel(id: number): GateResult {
    return this.lifted(id, 'cancel');
  }

  private lifted(id: number, type: 'up' | 'cancel'): GateResult {
    if (id === this.penId) {
      this.penId = null;
      this.penUpAt = this.now();
    }
    if (this.rejected.delete(id)) return { forward: [], rejected: [] };
    this.passed.delete(id);
    return { forward: [{ type, id }], rejected: [] };
  }

  /** The pen came down: touches still on probation were the hand. */
  private penDown(sample: PointerSample): GateResult {
    const penDown: GateEvent = { type: 'down', sample };
    if (this.now() >= this.probationEnds || this.onProbation.size === 0) {
      return { forward: [penDown], rejected: [] };
    }
    const hand = [...this.onProbation].filter((id) => this.passed.has(id));
    const rejected = hand.map((id) => ({ id, rule: 'hand before pen' as const }));
    hand.forEach((id) => {
      this.passed.delete(id);
      this.rejected.set(id, 'hand before pen');
    });
    this.onProbation.clear();
    this.probationEnds = -Infinity;
    const cancels = hand.map((id): GateEvent => ({ type: 'cancel', id }));
    return { forward: [...cancels, penDown], rejected, probation: 'take back' };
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
    const penActive = this.penId !== null || this.now() - this.penUpAt < this.settings.handZoneMs;
    if (!penActive) return false;
    const below = at.y > tip.y - HAND_ZONE_MARGIN_PX;
    const handSide =
      this.settings.handedness === 'right'
        ? at.x > tip.x - HAND_ZONE_MARGIN_PX
        : at.x < tip.x + HAND_ZONE_MARGIN_PX;
    return below && handSide;
  }
}
