/**
 * The lasso: draw a loop to select strokes, then move them (drag inside the frame) or resize
 * them (drag a corner). Pure logic without the DOM or the canvas, so it is tested on its own;
 * the engine feeds it positions and draws what it says.
 *
 * Each move or resize is one undo step of `replace` changes (same IDs, new points). The other
 * actions on a selection (recolour, delete, copy) are the small functions below the class.
 */
import type { Element, PageChange, PaletteColour } from '@lemmaboard/schema';
import type { Point } from '../camera.ts';
import type { Box } from '../geometry/hit.ts';
import {
  IDENTITY,
  cornerAt,
  inkBox,
  insideBox,
  isIdentity,
  resizeTransform,
  selectInLoop,
  transformElement,
  type Corner,
  type Transform,
} from '../geometry/lasso.ts';
import type { EditStep } from '../history.ts';

/** Sizes on screen (CSS px) that the engine turns into mm for the current zoom. */
export interface LassoReach {
  /** Space between the ink and the frame (mm). */
  padding: number;
  /** How close to a corner handle counts as grabbing it (mm). */
  handle: number;
}

type Drag =
  | { kind: 'loop'; loop: Point[] }
  | { kind: 'move'; start: Point }
  | { kind: 'resize'; start: Point; corner: Corner; box: Box };

export class LassoTool {
  private selected = new Set<string>();
  private drag: Drag | null = null;
  /** How the selection is being moved or resized right now (shown, not saved yet). */
  private current: Transform = IDENTITY;

  get selection(): ReadonlySet<string> {
    return this.selected;
  }

  get busy(): boolean {
    return this.drag !== null;
  }

  /** A selection is being moved or resized. */
  get dragging(): boolean {
    return this.drag !== null && this.drag.kind !== 'loop';
  }

  /** The loop being drawn, or null. */
  get loop(): readonly Point[] | null {
    return this.drag?.kind === 'loop' ? this.drag.loop : null;
  }

  /** The move or resize going on (identity when none). */
  get transform(): Transform {
    return this.current;
  }

  /** Selects exactly these IDs (after paste or duplicate). */
  select(ids: Iterable<string>): void {
    this.selected = new Set(ids);
  }

  clear(): void {
    this.selected = new Set();
    this.drag = null;
    this.current = IDENTITY;
  }

  /** Forgets selected elements that are no longer on the page. Returns true if any went. */
  keepOnly(elements: readonly Element[]): boolean {
    if (this.selected.size === 0) return false;
    const there = new Set(elements.map((e) => e.id));
    const kept = [...this.selected].filter((id) => there.has(id));
    if (kept.length === this.selected.size) return false;
    this.selected = new Set(kept);
    return true;
  }

  selectedElements(elements: readonly Element[]): Element[] {
    return elements.filter((e) => this.selected.has(e.id));
  }

  /** The frame around the selection (with padding), or null when nothing is selected. */
  frame(elements: readonly Element[], padding: number): Box | null {
    const box = inkBox(this.selectedElements(elements));
    if (!box) return null;
    return {
      left: box.left - padding,
      top: box.top - padding,
      right: box.right + padding,
      bottom: box.bottom + padding,
    };
  }

  /**
   * Pen, mouse or finger down at `p`: on a corner handle → resize; inside the frame → move;
   * anywhere else → the selection ends and a new loop begins (a tap outside just deselects).
   */
  down(p: Point, elements: readonly Element[], reach: LassoReach): void {
    const box = this.frame(elements, reach.padding);
    if (box) {
      const corner = cornerAt(box, p, reach.handle);
      if (corner) {
        this.drag = { kind: 'resize', start: p, corner, box };
        return;
      }
      if (insideBox(p, box)) {
        this.drag = { kind: 'move', start: p };
        return;
      }
    }
    this.selected = new Set();
    this.drag = { kind: 'loop', loop: [p] };
  }

  move(p: Point): void {
    const drag = this.drag;
    if (!drag) return;
    if (drag.kind === 'loop') {
      drag.loop.push(p);
    } else if (drag.kind === 'move') {
      this.current = { ...IDENTITY, dx: p.x - drag.start.x, dy: p.y - drag.start.y };
    } else {
      this.current = resizeTransform(drag.box, drag.corner, p.x - drag.start.x, p.y - drag.start.y);
    }
  }

  /**
   * Lifted: a loop selects what it surrounds; a move or resize becomes one undo step (null
   * when nothing changed).
   */
  up(elements: readonly Element[]): EditStep | null {
    const drag = this.drag;
    const transform = this.current;
    this.drag = null;
    this.current = IDENTITY;
    if (!drag) return null;
    if (drag.kind === 'loop') {
      this.selected = selectInLoop(elements, drag.loop);
      return null;
    }
    if (isIdentity(transform)) return null;
    return replaceStep(this.selectedElements(elements), (e) => transformElement(e, transform));
  }

  /** The browser took the pointer away: nothing changes. */
  cancel(): void {
    if (this.drag?.kind === 'loop') this.selected = new Set();
    this.drag = null;
    this.current = IDENTITY;
  }
}

/** Every element changed by `change`, as one undo step (null if there are none). */
export function replaceStep(
  elements: readonly Element[],
  change: (element: Element) => Element,
): EditStep | null {
  if (elements.length === 0) return null;
  return {
    changes: elements.map((e): PageChange => ({ op: 'replace', element: change(e) })),
    undo: elements.map((e): PageChange => ({ op: 'replace', element: e })),
  };
}

export function recolourStep(elements: readonly Element[], colour: PaletteColour) {
  return replaceStep(
    elements.filter((e) => e.colour !== colour),
    (e) => ({ ...e, colour }),
  );
}

/** Deleting: undo puts the same elements back, with their IDs and places in the drawing order. */
export function deleteStep(elements: readonly Element[]): EditStep | null {
  if (elements.length === 0) return null;
  return {
    changes: elements.map((e): PageChange => ({ op: 'remove', id: e.id })),
    undo: elements.map((e): PageChange => ({ op: 'add', element: e })),
  };
}

/** Adding new elements (paste, duplicate): undo removes them again. */
export function addStep(elements: readonly Element[]): EditStep | null {
  if (elements.length === 0) return null;
  return {
    changes: elements.map((e): PageChange => ({ op: 'add', element: e })),
    undo: elements.map((e): PageChange => ({ op: 'remove', id: e.id })),
  };
}
