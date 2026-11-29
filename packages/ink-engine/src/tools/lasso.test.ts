import { applyPageChanges, emptyPageContent, type Element, type Stroke } from '@lemmaboard/schema';
import { describe, expect, it } from 'vitest';
import { LassoTool, addStep, deleteStep, recolourStep } from './lasso.ts';

const ID = (n: number) => `0193a1b2-c3d4-7e5f-8a9b-00000000000${n}`;

function stroke(n: number, x: number, y: number): Stroke {
  return {
    id: ID(n),
    type: 'stroke',
    z: `a${n}`,
    tool: 'pen',
    colour: 'okabe:black',
    width: 1,
    pressure: false,
    points: [
      [x, y, 0.5],
      [x + 4, y, 0.5],
    ],
  };
}

const REACH = { padding: 1, handle: 2 };

/** Draws a loop around the square from (left, top) to (right, bottom). */
function loopAround(
  lasso: LassoTool,
  elements: Element[],
  l: number,
  t: number,
  r: number,
  b: number,
) {
  lasso.down({ x: l, y: t }, elements, REACH);
  lasso.move({ x: r, y: t });
  lasso.move({ x: r, y: b });
  lasso.move({ x: l, y: b });
  return lasso.up(elements);
}

const apply = (elements: Element[], changes: Parameters<typeof applyPageChanges>[1]) =>
  applyPageChanges({ ...emptyPageContent(), elements }, changes).elements;

describe('lasso tool', () => {
  const page = [stroke(1, 0, 0), stroke(2, 0, 10), stroke(3, 50, 50)];

  it('selects with a loop; the loop itself changes nothing', () => {
    const lasso = new LassoTool();
    expect(loopAround(lasso, page, -2, -2, 8, 14)).toBeNull();
    expect([...lasso.selection]).toEqual([ID(1), ID(2)]);
    expect(lasso.frame(page, 1)).toEqual({ left: -1.5, top: -1.5, right: 5.5, bottom: 11.5 });
  });

  it('moves the selection by dragging inside the frame, as one undo step', () => {
    const lasso = new LassoTool();
    loopAround(lasso, page, -2, -2, 8, 14);
    lasso.down({ x: 2, y: 5 }, page, REACH);
    expect(lasso.dragging).toBe(true);
    lasso.move({ x: 12, y: 5 });
    lasso.move({ x: 22, y: 7 });
    expect(lasso.transform).toMatchObject({ dx: 20, dy: 2, scale: 1 });
    const step = lasso.up(page)!;
    expect(step.changes.map((c) => c.op)).toEqual(['replace', 'replace']);
    const after = apply(page, step.changes);
    expect(after.find((e) => e.id === ID(1))!.points[0]).toEqual([20, 2, 0.5]);
    // Undo gives back exactly what was there.
    expect(apply(after, step.undo)).toEqual(page);
    // Still selected after the move.
    expect(lasso.selection.size).toBe(2);
  });

  it('resizes by dragging a corner handle', () => {
    const lasso = new LassoTool();
    loopAround(lasso, page, -2, -2, 8, 14);
    // The frame's bottom-right corner is at (5.5, 11.5).
    lasso.down({ x: 5.5, y: 11.5 }, page, REACH);
    lasso.move({ x: 5.5 + 7, y: 11.5 + 13 }); // along the diagonal (7 × 13): twice as big
    expect(lasso.transform.scale).toBeCloseTo(2);
    const step = lasso.up(page)!;
    const resized = apply(page, step.changes).find((e) => e.id === ID(2))!;
    expect(resized.width).toBe(2);
  });

  it('a tap inside the frame without moving changes nothing', () => {
    const lasso = new LassoTool();
    loopAround(lasso, page, -2, -2, 8, 14);
    lasso.down({ x: 2, y: 5 }, page, REACH);
    expect(lasso.up(page)).toBeNull();
    expect(lasso.selection.size).toBe(2);
  });

  it('a tap outside the frame ends the selection', () => {
    const lasso = new LassoTool();
    loopAround(lasso, page, -2, -2, 8, 14);
    lasso.down({ x: 30, y: 30 }, page, REACH);
    expect(lasso.up(page)).toBeNull();
    expect(lasso.selection.size).toBe(0);
  });

  it('forgets selected strokes that are gone', () => {
    const lasso = new LassoTool();
    loopAround(lasso, page, -2, -2, 8, 14);
    expect(lasso.keepOnly([page[1]!, page[2]!])).toBe(true);
    expect([...lasso.selection]).toEqual([ID(2)]);
    expect(lasso.keepOnly([page[1]!])).toBe(false);
  });
});

describe('lasso actions', () => {
  const page = [stroke(1, 0, 0), { ...stroke(2, 0, 10), colour: 'okabe:blue' as const }];

  it('recolours, and undo brings the old colours back', () => {
    const step = recolourStep(page, 'okabe:blue')!;
    // The stroke that is blue already is left out.
    expect(step.changes).toHaveLength(1);
    const after = apply(page, step.changes);
    expect(after.every((e) => e.colour === 'okabe:blue')).toBe(true);
    expect(apply(after, step.undo)).toEqual(page);
    expect(recolourStep([page[1]!], 'okabe:blue')).toBeNull();
  });

  it('deletes, and undo puts the same strokes back', () => {
    const step = deleteStep(page)!;
    expect(apply(page, step.changes)).toEqual([]);
    expect(apply([], step.undo)).toEqual(page);
    expect(deleteStep([])).toBeNull();
  });

  it('adds (paste, duplicate), and undo removes them again', () => {
    const step = addStep(page)!;
    expect(apply([], step.changes)).toEqual(page);
    expect(apply(page, step.undo)).toEqual([]);
  });
});
