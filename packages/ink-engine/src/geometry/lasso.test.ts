import type { Stroke, StrokePoint } from '@lemmaboard/schema';
import { describe, expect, it } from 'vitest';
import {
  IDENTITY,
  cornerAt,
  inkBox,
  insideLoop,
  resizeTransform,
  selectInLoop,
  shareInside,
  transformElement,
} from './lasso.ts';

/** A 10 × 10 mm square loop from (0, 0) to (10, 10). */
const SQUARE = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 0, y: 10 },
];

const ID = (n: number) => `0193a1b2-c3d4-7e5f-8a9b-00000000000${n}`;

function stroke(n: number, points: [number, number][], width = 1): Stroke {
  return {
    id: ID(n),
    type: 'stroke',
    z: `a${n}`,
    tool: 'pen',
    colour: 'okabe:black',
    width,
    pressure: false,
    points: points.map(([x, y]): StrokePoint => [x, y, 0.5]),
  };
}

describe('inside the loop', () => {
  it('tells inside from outside', () => {
    expect(insideLoop({ x: 5, y: 5 }, SQUARE)).toBe(true);
    expect(insideLoop({ x: 15, y: 5 }, SQUARE)).toBe(false);
    expect(insideLoop({ x: -1, y: -1 }, SQUARE)).toBe(false);
  });

  it('measures the share of a stroke that lies inside', () => {
    // From x = 5 to x = 15: half inside.
    expect(
      shareInside(
        stroke(1, [
          [5, 5],
          [15, 5],
        ]).points,
        SQUARE,
      ),
    ).toBeCloseTo(0.5, 1);
    expect(
      shareInside(
        stroke(1, [
          [2, 2],
          [8, 8],
        ]).points,
        SQUARE,
      ),
    ).toBeCloseTo(1);
    expect(
      shareInside(
        stroke(1, [
          [20, 20],
          [30, 30],
        ]).points,
        SQUARE,
      ),
    ).toBe(0);
  });

  it('measures a long piece that starts outside and ends inside', () => {
    // One straight piece from x = −20 to x = 5: only 5 of its 25 mm are inside.
    expect(
      shareInside(
        stroke(1, [
          [-20, 5],
          [5, 5],
        ]).points,
        SQUARE,
      ),
    ).toBeCloseTo(0.2, 1);
  });

  it('counts a dot as inside or outside', () => {
    expect(shareInside(stroke(1, [[3, 3]]).points, SQUARE)).toBe(1);
    expect(
      shareInside(
        stroke(1, [
          [3, 3],
          [3, 3],
        ]).points,
        SQUARE,
      ),
    ).toBe(1);
    expect(shareInside(stroke(1, [[13, 3]]).points, SQUARE)).toBe(0);
  });
});

describe('selecting with a loop', () => {
  it('selects strokes with most of their length inside', () => {
    const elements = [
      stroke(1, [
        [2, 2],
        [8, 2],
      ]), // all inside
      stroke(2, [
        [2, 5],
        [12, 5],
      ]), // 80 % inside: the loop clipped its end
      stroke(3, [
        [8, 8],
        [18, 8],
      ]), // 20 % inside
      stroke(4, [
        [30, 30],
        [40, 40],
      ]), // far away
    ];
    expect([...selectInLoop(elements, SQUARE)]).toEqual([ID(1), ID(2)]);
  });

  it('selects nothing with a loop of fewer than three points (a tap)', () => {
    expect(selectInLoop([stroke(1, [[2, 2]])], [{ x: 2, y: 2 }]).size).toBe(0);
  });
});

describe('frame and handles', () => {
  it('puts the frame around the ink, including half the stroke width', () => {
    const box = inkBox([
      stroke(
        1,
        [
          [0, 0],
          [10, 0],
        ],
        2,
      ),
      stroke(2, [[5, 5]], 1),
    ]);
    expect(box).toEqual({ left: -1, top: -1, right: 11, bottom: 5.5 });
    expect(inkBox([])).toBeNull();
  });

  it('finds the corner handle near a point', () => {
    const box = { left: 0, top: 0, right: 10, bottom: 10 };
    expect(cornerAt(box, { x: 9.5, y: 0.5 }, 2)).toBe('top-right');
    expect(cornerAt(box, { x: 0, y: 10 }, 2)).toBe('bottom-left');
    expect(cornerAt(box, { x: 5, y: 5 }, 2)).toBeNull();
  });
});

describe('moving and resizing', () => {
  it('moves points and keeps ID, order, colour and pressure', () => {
    const original = stroke(1, [
      [1, 2],
      [3, 4],
    ]);
    const moved = transformElement(original, { ...IDENTITY, dx: 10, dy: -1 });
    expect(moved).toEqual({
      ...original,
      points: [
        [11, 1, 0.5],
        [13, 3, 0.5],
      ],
    });
  });

  it('rounds moved points like drawn ones', () => {
    const moved = transformElement(stroke(1, [[1, 1]]), { ...IDENTITY, dx: 0.123456 });
    expect(moved.points[0]).toEqual([1.12, 1, 0.5]);
  });

  it('resizes from a corner, keeping the opposite corner and the proportions', () => {
    const box = { left: 0, top: 0, right: 10, bottom: 20 };
    // Dragging the bottom-right corner by (10, 20): twice as big, the top-left stays.
    const t = resizeTransform(box, 'bottom-right', 10, 20);
    expect(t).toEqual({ origin: { x: 0, y: 0 }, scale: 2, dx: 0, dy: 0 });
    // A sideways wobble (only x) changes the size along the diagonal only a little.
    expect(resizeTransform(box, 'bottom-right', 10, 0).scale).toBeCloseTo(1.2);
    // Dragging the top-left corner inwards makes it smaller around the bottom-right.
    const smaller = resizeTransform(box, 'top-left', 5, 10);
    expect(smaller.origin).toEqual({ x: 10, y: 20 });
    expect(smaller.scale).toBeCloseTo(0.5);
  });

  it('never resizes to nothing or turns the selection inside out', () => {
    const box = { left: 0, top: 0, right: 10, bottom: 10 };
    const t = resizeTransform(box, 'bottom-right', -50, -50);
    expect(t.scale).toBeCloseTo(0.2); // 2 mm of 10 mm
  });

  it('scales the width with the size, within the allowed widths', () => {
    const original = stroke(
      1,
      [
        [0, 0],
        [10, 0],
      ],
      0.6,
    );
    const t = { origin: { x: 0, y: 0 }, scale: 2, dx: 0, dy: 0 };
    const bigger = transformElement(original, t);
    expect(bigger.width).toBe(1.2);
    expect(bigger.points.map((p) => p[0])).toEqual([0, 20]);
    expect(transformElement(original, { ...t, scale: 0.01 }).width).toBe(0.1);
    expect(transformElement(stroke(2, [[0, 0]], 8), { ...t, scale: 3 }).width).toBe(10);
  });
});
