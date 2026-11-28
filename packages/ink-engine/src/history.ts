/**
 * Undo and redo for everything done on a page while it is open: drawing, erasing, and later the
 * lasso. Each step holds the page changes it made *and* the changes that undo it, so undo and
 * redo are just "send these changes". Because every change is safe to repeat (see
 * page-changes.ts in the schema), undoing something that another device changed meanwhile can
 * never break the page.
 */
import type { PageChange } from '@lemmaboard/schema';

export interface EditStep {
  changes: PageChange[];
  undo: PageChange[];
}

/** Steps further back than this are forgotten (each holds whole strokes). */
const MAX_STEPS = 200;

export class History {
  private done: EditStep[] = [];
  private undone: EditStep[] = [];

  /** Something new was done: it can be undone, and what was undone before cannot be redone. */
  push(step: EditStep): void {
    this.done.push(step);
    if (this.done.length > MAX_STEPS) this.done.shift();
    this.undone = [];
  }

  /** The changes that undo the last step, or null if there is nothing to undo. */
  undo(): PageChange[] | null {
    const step = this.done.pop();
    if (!step) return null;
    this.undone.push(step);
    return step.undo;
  }

  /** The changes that redo the last undone step, or null. */
  redo(): PageChange[] | null {
    const step = this.undone.pop();
    if (!step) return null;
    this.done.push(step);
    return step.changes;
  }

  get canUndo(): boolean {
    return this.done.length > 0;
  }

  get canRedo(): boolean {
    return this.undone.length > 0;
  }
}
