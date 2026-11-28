import type { Stroke, StrokePoint } from '@lemmaboard/schema';
import { describe, expect, it } from 'vitest';
import { eraserTouches } from '../geometry/hit.ts';
import { cutStroke } from '../geometry/split.ts';
import { History } from '../history.ts';
import { EraserGesture } from './eraser.ts';

/** A horizontal line from x = 0 to x = 20 mm at y = 10, one point per mm. */
const line: StrokePoint[] = Array.from({ length: 21 }, (_, i) => [i, 10, 0.5]);

function stroke(id: string, fields: Partial<Stroke> = {}): Stroke {
  return {
    id,
    type: 'stroke',
    z: 'a0',
    tool: 'pen',
    colour: 'okabe:black',
    width: 0.6,
    pressure: true,
    points: line,
    ...fields,
  };
}

const A = '0193a1b2-c3d4-7e5f-8a9b-00000000000a';
const B = '0193a1b2-c3d4-7e5f-8a9b-00000000000b';

describe('eraser hit test', () => {
  it('touches a stroke it crosses, and one within its radius plus half the stroke width', () => {
    // Crossing the line from above to below.
    expect(eraserTouches(line, 0.6, { x: 5, y: 5 }, { x: 5, y: 15 }, 1)).toBe(true);
    // Passing 1.2 mm above the line: radius 1 + half width 0.3 = 1.3 reaches it.
    expect(eraserTouches(line, 0.6, { x: 0, y: 8.8 }, { x: 20, y: 8.8 }, 1)).toBe(true);
    // 1.4 mm above: just misses.
    expect(eraserTouches(line, 0.6, { x: 0, y: 8.6 }, { x: 20, y: 8.6 }, 1)).toBe(false);
    // A wide (highlighter-like) stroke is touched from further away.
    expect(eraserTouches(line, 4, { x: 0, y: 8.6 }, { x: 20, y: 8.6 }, 1)).toBe(true);
  });

  it('works for a dot (a stroke of one point) and for an eraser that does not move', () => {
    const dot: StrokePoint[] = [[5, 5, 0.5]];
    expect(eraserTouches(dot, 0.6, { x: 5.5, y: 5 }, { x: 5.5, y: 5 }, 1)).toBe(true);
    expect(eraserTouches(dot, 0.6, { x: 8, y: 5 }, { x: 8, y: 5 }, 1)).toBe(false);
  });
});

describe('partial eraser: cutting strokes', () => {
  const across = (x: number) =>
    [
      { x, y: 0 },
      { x, y: 20 },
    ] as const;

  it('cuts a line in two where the eraser crosses it, exactly at the eraser’s edge', () => {
    const pieces = cutStroke(line, 0.6, ...across(10), 1)!;
    expect(pieces).toHaveLength(2);
    const [left, right] = pieces as [StrokePoint[], StrokePoint[]];
    // The eraser reaches 1 + 0.3 = 1.3 mm on each side of x = 10.
    expect(left[0]).toEqual([0, 10, 0.5]);
    expect(left.at(-1)![0]).toBeCloseTo(8.7, 1);
    expect(right[0]![0]).toBeCloseTo(11.3, 1);
    expect(right.at(-1)).toEqual([20, 10, 0.5]);
  });

  it('shortens a stroke when its end is erased', () => {
    const pieces = cutStroke(line, 0.6, ...across(19.5), 1)!;
    expect(pieces).toHaveLength(1);
    expect(pieces[0]![0]).toEqual([0, 10, 0.5]);
    expect(pieces[0]!.at(-1)![0]).toBeCloseTo(18.2, 1);
  });

  it('erases a stroke completely, and leaves no tiny leftovers', () => {
    const short: StrokePoint[] = [
      [10, 10, 0.5],
      [11, 10, 0.5],
    ];
    expect(cutStroke(short, 0.6, { x: 9, y: 10 }, { x: 12, y: 10 }, 1)).toEqual([]);
    // Only a sliver (0.2 mm) would be left at one end: dropped too.
    expect(cutStroke(short, 0.6, ...across(9.5), 1)!.every((p) => p.length > 0)).toBe(true);
  });

  it('cuts where a long line piece crosses, even far from any recorded point', () => {
    // Only two points 20 mm apart: the cut must still be in the middle.
    const long: StrokePoint[] = [
      [0, 10, 0.2],
      [20, 10, 0.8],
    ];
    const [left, right] = cutStroke(long, 0.6, ...across(10), 1) as [StrokePoint[], StrokePoint[]];
    expect(left.at(-1)![0]).toBeCloseTo(8.7, 1);
    expect(right[0]![0]).toBeCloseTo(11.3, 1);
    // The pressure at the cut is where it was along the line.
    expect(left.at(-1)![2]).toBeCloseTo(0.2 + 0.6 * (8.7 / 20), 2);
  });

  it('leaves a stroke it does not reach alone', () => {
    expect(cutStroke(line, 0.6, { x: 0, y: 0 }, { x: 20, y: 0 }, 1)).toBeNull();
  });
});

describe('eraser gesture', () => {
  it('whole strokes: removes every stroke it touches, as one undo step', () => {
    const gesture = new EraserGesture([stroke(A), stroke(B, { points: [[0, 50, 0.5]] })], {
      mode: 'stroke',
      highlighterOnly: false,
    });
    gesture.moveTo({ x: 5, y: 5 }, 1);
    expect(gesture.moveTo({ x: 5, y: 15 }, 1)).toBe(true);
    expect(gesture.elements().map((e) => e.id)).toEqual([B]);
    expect(gesture.result()).toEqual({
      changes: [{ op: 'remove', id: A }],
      undo: [{ op: 'add', element: stroke(A) }],
    });
  });

  it('partial: replaces a cut stroke by its pieces, which keep its look and place', () => {
    const gesture = new EraserGesture([stroke(A, { colour: 'okabe:blue', z: 'a5' })], {
      mode: 'partial',
      highlighterOnly: false,
    });
    gesture.moveTo({ x: 10, y: 0 }, 1);
    gesture.moveTo({ x: 10, y: 20 }, 1);
    const pieces = gesture.elements();
    expect(pieces).toHaveLength(2);
    for (const piece of pieces) {
      expect(piece).toMatchObject({ colour: 'okabe:blue', z: 'a5', width: 0.6 });
      expect(piece.id).not.toBe(A);
    }
    const step = gesture.result()!;
    expect(step.changes[0]).toEqual({ op: 'remove', id: A });
    expect(step.changes.slice(1).map((c) => c.op)).toEqual(['add', 'add']);
    // Undo removes the pieces and brings back the whole stroke.
    expect(step.undo.slice(0, 2).map((c) => c.op)).toEqual(['remove', 'remove']);
    expect(step.undo[2]).toEqual({
      op: 'add',
      element: stroke(A, { colour: 'okabe:blue', z: 'a5' }),
    });
  });

  it('partial: a piece cut again in the same gesture is not sent twice', () => {
    const gesture = new EraserGesture([stroke(A)], { mode: 'partial', highlighterOnly: false });
    gesture.moveTo({ x: 5, y: 0 }, 1);
    gesture.moveTo({ x: 5, y: 20 }, 1); // two pieces
    gesture.moveTo({ x: 15, y: 20 }, 1);
    gesture.moveTo({ x: 15, y: 0 }, 1); // the right piece is cut again
    const step = gesture.result()!;
    const added = step.changes.filter((c) => c.op === 'add');
    expect(added).toHaveLength(3);
    // Every piece sent is one that is still shown.
    const shown = new Set(gesture.elements().map((e) => e.id));
    for (const change of added) expect(shown.has(change.element.id)).toBe(true);
  });

  it('“highlighter only” leaves ink alone', () => {
    const marker = stroke(B, { tool: 'highlighter', width: 5 });
    const gesture = new EraserGesture([stroke(A), marker], {
      mode: 'stroke',
      highlighterOnly: true,
    });
    gesture.moveTo({ x: 5, y: 5 }, 1);
    gesture.moveTo({ x: 5, y: 15 }, 1);
    expect(gesture.elements().map((e) => e.id)).toEqual([A]);
  });

  it('erasing nothing is no undo step', () => {
    const gesture = new EraserGesture([stroke(A)], { mode: 'stroke', highlighterOnly: false });
    gesture.moveTo({ x: 0, y: 0 }, 1);
    gesture.moveTo({ x: 20, y: 0 }, 1);
    expect(gesture.result()).toBeNull();
  });
});

describe('undo history', () => {
  it('undoes and redoes steps in order; something new clears what could be redone', () => {
    const history = new History();
    const add = {
      changes: [{ op: 'remove' as const, id: A }],
      undo: [{ op: 'remove' as const, id: B }],
    };
    history.push(add);
    expect(history.canUndo).toBe(true);
    expect(history.undo()).toEqual(add.undo);
    expect(history.canUndo).toBe(false);
    expect(history.redo()).toEqual(add.changes);
    history.undo();
    history.push(add);
    expect(history.canRedo).toBe(false);
    expect(history.redo()).toBeNull();
  });
});
