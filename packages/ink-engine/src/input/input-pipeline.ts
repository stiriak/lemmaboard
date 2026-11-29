/**
 * The way every pointer event takes through the engine:
 *
 *   browser (dom-input.ts) → palm rejection → input router → the engine's actions
 *                                       ↘ contact log (debug overlay) ↙
 *
 * Palm rejection may take a touch back when the pen comes right after it; this class then tells
 * the engine to go back to the view from before the touch. It also writes every decision into
 * the contact log while the debug overlay is on.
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
  /** Remember the view (zoom and scroll) as it is now: a touch may be taken back. */
  rememberView(): void;
  /** The touches were the hand: go back to the remembered view. */
  restoreView(): void;
}

/** The palm settings the app chooses ("Draw with finger" is set with `setFingerDraws`). */
export type PalmOptions = Omit<PalmSettings, 'fingerDraws'>;

/** Until the router has decided. */
const UNDECIDED: ContactDecision = { accepted: false, use: '…' };

export class InputPipeline {
  private readonly router: InputRouter;
  private readonly palm: PalmRejection;
  private readonly callbacks: PipelineCallbacks;
  private readonly now: () => number;
  private contacts: ContactLog | null = null;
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
    this.contacts?.down(sample, UNDECIDED, this.now());
    this.apply(this.palm.down(sample));
  }

  move(samples: PointerSample[]): void {
    if (this.contacts) samples.forEach((sample) => this.contacts!.move(sample));
    this.apply(this.palm.move(samples));
  }

  up(id: number): void {
    this.contacts?.up(id, this.now(), false);
    this.apply(this.palm.up(id));
  }

  cancel(id: number): void {
    this.contacts?.up(id, this.now(), true);
    this.apply(this.palm.cancel(id));
  }

  private apply(result: GateResult): void {
    for (const { id, rule } of result.rejected) {
      const taken = result.probation === 'take back' ? ' (taken back)' : '';
      this.contacts?.decide(id, { accepted: false, use: `ignored: ${rule}${taken}` });
    }
    if (result.probation === 'start') this.callbacks.rememberView();
    // Taking back: the router cancels the hand's touches first, then the view goes back, and
    // only then does the pen come down (its first point is placed in the restored view).
    let restore = result.probation === 'take back';
    for (const event of result.forward) {
      if (restore && event.type !== 'cancel') {
        this.callbacks.restoreView();
        restore = false;
      }
      this.forward(event);
    }
    if (restore) this.callbacks.restoreView();
    if (this.contacts) this.callbacks.logChanged();
  }

  private forward(event: GateEvent): void {
    switch (event.type) {
      case 'down': {
        const actions = this.router.down(event.sample);
        this.contacts?.decide(event.sample.id, this.router.lastDecision);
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
