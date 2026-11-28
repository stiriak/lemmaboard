/**
 * One eraser gesture, from putting the eraser down to lifting it.
 *
 * While it moves, the page is shown with what is erased so far; nothing is sent yet. When it is
 * lifted, `result()` compares the page before and after and returns one undo step: the strokes
 * that went, and (partial eraser) the pieces that are left, each a new stroke with its own ID
 * and the place in the drawing order of the stroke it came from. So one gesture is one undo,
 * however many strokes it touched.
 */
import { newId, type Element, type PageChange } from '@lemmaboard/schema';
import type { Point } from '../camera.ts';
import { eraserTouches } from '../geometry/hit.ts';
import { cutStroke } from '../geometry/split.ts';
import type { EditStep } from '../history.ts';

export type EraserMode = 'stroke' | 'partial';

export interface EraserSettings {
  /** Whole strokes, or only where it rubs. */
  mode: EraserMode;
  /** Only highlighter strokes are erased (ink stays). */
  highlighterOnly: boolean;
}

export class EraserGesture {
  private readonly before: ReadonlyMap<string, Element>;
  /** The page as it looks now, in drawing order of insertion (a Map keeps that order). */
  private readonly shown: Map<string, Element>;
  private last: Point | null = null;
  private readonly settings: EraserSettings;

  constructor(elements: readonly Element[], settings: EraserSettings) {
    this.before = new Map(elements.map((e) => [e.id, e]));
    this.shown = new Map(this.before);
    this.settings = settings;
  }

  /** The eraser moved to `to` (page mm); `radius` in mm. Returns true if anything changed. */
  moveTo(to: Point, radius: number): boolean {
    const from = this.last ?? to;
    this.last = to;
    let changed = false;
    // A copy: pieces added below must not be visited (and cut again) in this same move.
    for (const [id, element] of [...this.shown]) {
      if (this.settings.highlighterOnly && element.tool !== 'highlighter') continue;
      if (this.settings.mode === 'stroke') {
        if (eraserTouches(element.points, element.width, from, to, radius)) {
          this.shown.delete(id);
          changed = true;
        }
        continue;
      }
      const pieces = cutStroke(element.points, element.width, from, to, radius);
      if (pieces === null) continue;
      this.shown.delete(id);
      for (const points of pieces) {
        const piece: Element = { ...element, id: newId(), points };
        this.shown.set(piece.id, piece);
      }
      changed = true;
    }
    return changed;
  }

  get position(): Point | null {
    return this.last;
  }

  elements(): Element[] {
    return [...this.shown.values()];
  }

  /** What the gesture did, as one undo step; null if it erased nothing. */
  result(): EditStep | null {
    const removed = [...this.before.values()].filter((e) => !this.shown.has(e.id));
    const added = [...this.shown.values()].filter((e) => !this.before.has(e.id));
    if (removed.length === 0 && added.length === 0) return null;
    const changes: PageChange[] = [
      ...removed.map((e): PageChange => ({ op: 'remove', id: e.id })),
      ...added.map((e): PageChange => ({ op: 'add', element: e })),
    ];
    const undo: PageChange[] = [
      ...added.map((e): PageChange => ({ op: 'remove', id: e.id })),
      ...removed.map((e): PageChange => ({ op: 'add', element: e })),
    ];
    return { changes, undo };
  }
}
