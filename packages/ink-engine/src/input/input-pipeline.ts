/**
 * The way every pointer event takes through the engine:
 *
 *   browser (dom-input.ts) → palm rejection → input router → the engine's actions
 *                                       ↘ contact log (debug overlay) ↙
 *
 * Palm rejection may hold a touch back for a moment; this class keeps the timer that passes it
 * on later, and writes every decision into the contact log while the debug overlay is on.
 */
import { ContactLog } from './contact-log.ts';
import {
  InputRouter,
  type ContactDecision,
  type InputAction,
  type PointerSample,
} from './input-router.ts';
import {
  PALM_DEFAULTS,
  PalmRejection,
  type GateEvent,
  type GateResult,
  type PalmSettings,
} from './palm-rejection.ts';

export interface PipelineCallbacks {
  /** What the engine should do (draw, pan, undo, ...). */
  actions(actions: InputAction[]): void;
  /** The contact log changed: the debug overlay needs drawing again. */
  logChanged(): void;
  /** A pen touched the screen (the first time since the pipeline was made). */
  penUsed(): void;
}

/** The palm settings the app chooses ("Draw with finger" is set with `setFingerDraws`). */
export type PalmOptions = Omit<PalmSettings, 'fingerDraws'>;

const HELD: ContactDecision = { accepted: false, use: 'held back (waiting for the pen)' };

export class InputPipeline {
  private readonly router: InputRouter;
  private readonly palm: PalmRejection;
  private readonly callbacks: PipelineCallbacks;
  private readonly now: () => number;
  private contacts: ContactLog | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private penReported = false;

  constructor(callbacks: PipelineCallbacks, now: () => number = () => performance.now()) {
    this.callbacks = callbacks;
    this.now = now;
    this.router = new InputRouter({ fingerDraws: false, spaceHeld: false }, now);
    this.palm = new PalmRejection(
      { ...PALM_DEFAULTS, penFirst: false, fingerDraws: false, handedness: 'right' },
      now,
    );
  }

  /** The contact log, while the debug overlay is on. */
  get log(): ContactLog | null {
    return this.contacts;
  }

  setDebugLog(on: boolean): void {
    this.contacts = on ? new ContactLog() : null;
  }

  setFingerDraws(fingerDraws: boolean): void {
    this.router.update({ fingerDraws });
    this.palm.update({ fingerDraws });
  }

  setSpaceHeld(spaceHeld: boolean): void {
    this.router.update({ spaceHeld });
  }

  setPalm(options: Partial<PalmOptions>): void {
    this.palm.update(options);
  }

  down(sample: PointerSample): void {
    if (sample.kind === 'pen' && !this.penReported) {
      this.penReported = true;
      this.callbacks.penUsed();
    }
    this.contacts?.down(sample, HELD, this.now());
    this.apply(this.palm.down(sample), false);
  }

  move(samples: PointerSample[]): void {
    if (this.contacts) samples.forEach((sample) => this.contacts!.move(sample));
    this.apply(this.palm.move(samples), false);
  }

  up(id: number): void {
    this.contacts?.up(id, this.now(), false);
    this.apply(this.palm.up(id), false);
  }

  cancel(id: number): void {
    this.contacts?.up(id, this.now(), true);
    this.apply(this.palm.cancel(id), false);
  }

  destroy(): void {
    clearTimeout(this.timer);
  }

  private apply(result: GateResult, released: boolean): void {
    for (const { id, rule } of result.rejected) {
      this.contacts?.decide(id, { accepted: false, use: `ignored: ${rule}` });
    }
    this.forward(result.forward, released);
    this.schedule();
    if (this.contacts) this.callbacks.logChanged();
  }

  private forward(events: GateEvent[], released: boolean): void {
    for (const event of events) {
      switch (event.type) {
        case 'down': {
          const actions = this.router.down(event.sample);
          const { accepted, use } = this.router.lastDecision;
          const decision = { accepted, use: released ? `${use} (after waiting)` : use };
          this.contacts?.decide(event.sample.id, decision);
          this.callbacks.actions(actions);
          break;
        }
        case 'move':
          this.callbacks.actions(this.router.move(event.samples));
          break;
        case 'up':
          this.callbacks.actions(this.router.up(event.id));
          break;
        case 'cancel':
          this.callbacks.actions(this.router.cancel(event.id));
          break;
      }
    }
  }

  /** A timer for the held-back touches: passed on when their time is up. */
  private schedule(): void {
    clearTimeout(this.timer);
    const at = this.palm.nextReleaseAt();
    if (at === null) return;
    this.timer = setTimeout(
      () => this.apply(this.palm.release(), true),
      Math.max(0, at - this.now()),
    );
  }
}
