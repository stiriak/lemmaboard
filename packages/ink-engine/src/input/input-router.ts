/**
 * Decides what each pointer does: draw, pan or zoom. Pure logic without the DOM, so it is
 * tested with made-up pointers; `dom-input.ts` feeds it the real browser events.
 *
 * It only sees the touches palm rejection let through (palm-rejection.ts). Its rules:
 * - Pen: draws. While a pen is down, touches are ignored (a resting hand does not scroll).
 *   The eraser end of a pen (Wacom, Surface, S Pen with button) erases.
 * - Mouse: left button draws; right or middle button, or left with Space held, pans.
 * - Finger: one finger pans, two fingers pan and pinch-zoom, once they move deliberately
 *   (gestures.ts). With "Draw with finger" on, one finger draws instead; a second finger turns
 *   it into a pan/zoom and the stroke is dropped.
 * - A quick tap with two fingers undoes, with three fingers redoes (see finger-taps.ts).
 */
import type { Point } from '../camera.ts';
import { FingerTaps } from './finger-taps.ts';
import { isDeliberate } from './gestures.ts';

export type PointerKind = 'pen' | 'mouse' | 'touch';

export interface PointerSample {
  id: number;
  kind: PointerKind;
  /** Position inside the drawing area, in CSS pixels. */
  x: number;
  y: number;
  /** 0–1. Only meaningful for pens; mice report a fake 0.5. */
  pressure: number;
  /** Which button changed (pointerdown): 0 left/tip, 1 middle, 2 right/barrel. */
  button: number;
  /** All pressed buttons as bits; 32 = the eraser end of a pen. */
  buttons: number;
  /** The contact's size in CSS px, as the device reports it (1 × 1 when it reports none). */
  width: number;
  height: number;
}

/** What the router decided about a pointer when it went down (for the debug overlay). */
export interface ContactDecision {
  accepted: boolean;
  /** What it does ("draw", "pan", ...) or why it is ignored. */
  use: string;
}

export type InputAction =
  /** `eraser`: the pen's eraser end is down; it erases whatever tool is chosen. */
  | { kind: 'stroke-start'; sample: PointerSample; eraser: boolean }
  | { kind: 'stroke-move'; samples: PointerSample[] }
  | { kind: 'stroke-end' }
  | { kind: 'stroke-cancel' }
  | { kind: 'pan'; dx: number; dy: number }
  | { kind: 'pinch'; factor: number; around: Point; dx: number; dy: number }
  /** A two-finger tap (undo) or a three-finger tap (redo). */
  | { kind: 'undo' }
  | { kind: 'redo' };

export interface RouterSettings {
  fingerDraws: boolean;
  /** True while the Space key is held (Space + drag pans with the mouse). */
  spaceHeld: boolean;
}

const ERASER_BUTTONS = 32;

export class InputRouter {
  private drawing: { id: number; kind: PointerKind } | null = null;
  /** A mouse pointer that pans, with its last position. */
  private panning: { id: number; last: Point } | null = null;
  /** Fingers on the screen that take part in pan/zoom, with their last positions. */
  private touches = new Map<number, Point>();
  /** Where those fingers were when the page last moved with them (or when they came down). */
  private anchors = new Map<number, Point>();
  /** The fingers moved deliberately: they scroll or zoom now (until a finger is added or lifted). */
  private gesturing = false;
  /** Fingers to ignore until they are lifted (they came down while the pen was writing). */
  private ignored = new Set<number>();

  private readonly taps: FingerTaps;

  private settings: RouterSettings;
  private decision: ContactDecision = { accepted: false, use: '' };

  /** `now` gives the time in ms; tests pass their own clock. */
  constructor(settings: RouterSettings, now: () => number = () => performance.now()) {
    this.settings = settings;
    this.taps = new FingerTaps(now);
  }

  update(settings: Partial<RouterSettings>): void {
    this.settings = { ...this.settings, ...settings };
  }

  /** What the last `down` decided. */
  get lastDecision(): ContactDecision {
    return this.decision;
  }

  get isDrawing(): boolean {
    return this.drawing !== null;
  }

  down(sample: PointerSample): InputAction[] {
    switch (sample.kind) {
      case 'pen':
        return this.penDown(sample);
      case 'mouse':
        return this.mouseDown(sample);
      case 'touch':
        return this.touchDown(sample);
    }
  }

  /** `samples` are all positions since the last event (coalesced events), the newest last. */
  move(samples: PointerSample[]): InputAction[] {
    const latest = samples.at(-1);
    if (!latest) return [];
    if (latest.kind === 'touch') {
      for (const sample of samples) this.taps.fingerMoved(sample.id, sample);
    }
    if (this.drawing?.id === latest.id) return [{ kind: 'stroke-move', samples }];
    if (this.panning?.id === latest.id) {
      const { last } = this.panning;
      this.panning.last = { x: latest.x, y: latest.y };
      return [{ kind: 'pan', dx: latest.x - last.x, dy: latest.y - last.y }];
    }
    if (this.touches.has(latest.id)) return this.touchMove(latest);
    return [];
  }

  up(id: number): InputAction[] {
    return this.release(id, 'stroke-end');
  }

  /** The browser took the pointer away (e.g. a system gesture): drop the stroke. */
  cancel(id: number): InputAction[] {
    return this.release(id, 'stroke-cancel');
  }

  private penDown(sample: PointerSample): InputAction[] {
    const actions: InputAction[] = [];
    this.taps.penDown();
    // The pen wins over a finger that was drawing or panning.
    if (this.drawing) actions.push({ kind: 'stroke-cancel' });
    this.touches.forEach((_, id) => this.ignored.add(id));
    this.touches.clear();
    this.restartGesture();
    this.drawing = { id: sample.id, kind: 'pen' };
    const eraser = (sample.buttons & ERASER_BUTTONS) !== 0;
    this.decision = { accepted: true, use: eraser ? 'erase (eraser end)' : 'draw' };
    actions.push({ kind: 'stroke-start', sample, eraser: (sample.buttons & ERASER_BUTTONS) !== 0 });
    return actions;
  }

  private mouseDown(sample: PointerSample): InputAction[] {
    if (this.drawing) {
      this.decision = { accepted: false, use: 'ignored: something else is drawing' };
      return [];
    }
    const pans = sample.button === 1 || sample.button === 2 || this.settings.spaceHeld;
    if (pans) {
      this.panning = { id: sample.id, last: { x: sample.x, y: sample.y } };
      this.decision = { accepted: true, use: 'pan' };
      return [];
    }
    if (sample.button !== 0) {
      this.decision = { accepted: false, use: 'ignored: button' };
      return [];
    }
    this.decision = { accepted: true, use: 'draw' };
    this.drawing = { id: sample.id, kind: 'mouse' };
    return [{ kind: 'stroke-start', sample, eraser: false }];
  }

  private touchDown(sample: PointerSample): InputAction[] {
    // Every finger counts for a tap, also a third one that does not pan or zoom.
    if (this.drawing?.kind !== 'pen') this.taps.fingerDown(sample.id, sample);
    if (this.drawing?.kind === 'pen' || this.touches.size >= 2) {
      this.ignored.add(sample.id);
      this.decision = {
        accepted: false,
        use: this.drawing?.kind === 'pen' ? 'ignored: pen is down' : 'ignored: third finger',
      };
      return [];
    }
    this.touches.set(sample.id, { x: sample.x, y: sample.y });
    this.restartGesture();
    this.decision = {
      accepted: true,
      use: this.touches.size === 1 && this.settings.fingerDraws ? 'draw (finger)' : 'pan/zoom',
    };
    if (this.touches.size === 1 && this.settings.fingerDraws) {
      this.drawing = { id: sample.id, kind: 'touch' };
      return [{ kind: 'stroke-start', sample, eraser: false }];
    }
    if (this.touches.size === 2 && this.drawing?.kind === 'touch') {
      // A second finger: the first one was not writing but starting a gesture.
      this.drawing = null;
      return [{ kind: 'stroke-cancel' }];
    }
    return [];
  }

  private touchMove(sample: PointerSample): InputAction[] {
    this.touches.set(sample.id, { x: sample.x, y: sample.y });
    const before = [...this.anchors.values()];
    const after = [...this.touches.values()];
    if (!this.gesturing && !isDeliberate(before, after)) return [];
    // From the anchors, so the page catches up with the fingers when the gesture starts.
    this.gesturing = true;
    this.anchors = new Map(this.touches);
    if (after.length === 1) {
      const [a] = before as [Point];
      return [{ kind: 'pan', dx: sample.x - a.x, dy: sample.y - a.y }];
    }
    const [a0, b0] = before as [Point, Point];
    const [a1, b1] = after as [Point, Point];
    const centreBefore = middle(a0, b0);
    const centreAfter = middle(a1, b1);
    const distanceBefore = Math.hypot(a0.x - b0.x, a0.y - b0.y);
    const distanceAfter = Math.hypot(a1.x - b1.x, a1.y - b1.y);
    return [
      {
        kind: 'pinch',
        factor: distanceBefore > 0 ? distanceAfter / distanceBefore : 1,
        around: centreAfter,
        dx: centreAfter.x - centreBefore.x,
        dy: centreAfter.y - centreBefore.y,
      },
    ];
  }

  /** A finger was added or lifted: the others must move deliberately again. */
  private restartGesture(): void {
    this.anchors = new Map(this.touches);
    this.gesturing = false;
  }

  private release(id: number, ending: 'stroke-end' | 'stroke-cancel'): InputAction[] {
    const actions: InputAction[] = [];
    this.ignored.delete(id);
    if (this.touches.delete(id)) this.restartGesture();
    if (this.panning?.id === id) this.panning = null;
    if (this.drawing?.id === id) {
      this.drawing = null;
      actions.push({ kind: ending });
    }
    const tap = this.taps.fingerUp(id, ending === 'stroke-cancel');
    if (tap) actions.push({ kind: tap });
    return actions;
  }
}

function middle(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}
