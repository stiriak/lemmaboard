import type { StrokePoint } from '@lemmaboard/schema';
import { describe, expect, it } from 'vitest';
import { outlineToPath, strokeOutline } from './outline.ts';
import { appendPoint, finishPoints, minDistanceFor, roundPoint } from './points.ts';

describe('stroke points', () => {
  it('are rounded to 0.01 mm and pressure to 3 decimals, within 0–1', () => {
    expect(roundPoint(12.34567, -0.004, 0.12345)).toEqual([12.35, 0, 0.123]);
    expect(roundPoint(1, 1, 1.7)[2]).toBe(1);
    expect(Object.is(roundPoint(-0.001, 0, 0)[0], -0)).toBe(false);
  });

  it('skip points too close to the previous one, but keep the first', () => {
    const points: StrokePoint[] = [];
    expect(appendPoint(points, [0, 0, 0.5], 0.1)).toBe(true);
    expect(appendPoint(points, [0.05, 0, 0.5], 0.1)).toBe(false);
    expect(appendPoint(points, [0.2, 0, 0.5], 0.1)).toBe(true);
    expect(points).toHaveLength(2);
  });

  it('end where the pen was lifted', () => {
    const points: StrokePoint[] = [[0, 0, 0.5]];
    finishPoints(points, [0.05, 0, 0.5]);
    expect(points.at(-1)).toEqual([0.05, 0, 0.5]);
    finishPoints(points, [0.05, 0, 0.5]);
    expect(points).toHaveLength(2);
  });

  it('use a finer distance when zoomed in', () => {
    expect(minDistanceFor(3.78)).toBe(0.1);
    expect(minDistanceFor(30)).toBeCloseTo(0.5 / 30);
  });
});

describe('stroke outline', () => {
  const line = (pressures: number[]): StrokePoint[] => pressures.map((p, i) => [i, 0, p]);
  const thickness = (outline: number[][]) => {
    const ys = outline.map(([, y]) => y!);
    return Math.max(...ys) - Math.min(...ys);
  };

  it('is wider where the pen is pressed harder', () => {
    const soft = strokeOutline({ points: line(Array(20).fill(0.2)), width: 1, pressure: true });
    const hard = strokeOutline({ points: line(Array(20).fill(0.9)), width: 1, pressure: true });
    expect(thickness(hard)).toBeGreaterThan(thickness(soft) * 1.5);
  });

  it('has an even width without pressure (mouse, finger)', () => {
    const soft = strokeOutline({ points: line(Array(20).fill(0.2)), width: 1, pressure: false });
    const hard = strokeOutline({ points: line(Array(20).fill(0.9)), width: 1, pressure: false });
    expect(thickness(soft)).toBeCloseTo(thickness(hard), 5);
    expect(thickness(soft)).toBeCloseTo(1, 1);
  });

  it('makes a dot from a single point', () => {
    const dot = strokeOutline({ points: [[5, 5, 0.5]], width: 1, pressure: false });
    expect(dot.length).toBeGreaterThan(4);
  });

  it('turns into an SVG path', () => {
    const path = outlineToPath([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]);
    expect(path).toMatch(/^M0,0 Q1,0 1,0\.5 .* Z$/);
    expect(outlineToPath([])).toBe('');
  });
});

describe('stroke outline follows the pen exactly (owner’s iPad test, 2026-11-28)', () => {
  /**
   * Shortest distance from a point to the outline's edge, or 0 if it is inside. "Inside" uses
   * the nonzero rule, like canvas `fill()` (the round end cap overlaps itself).
   */
  function distanceToOutline(outline: number[][], [px, py]: readonly number[]): number {
    let winding = 0;
    let best = Infinity;
    for (let i = 0; i < outline.length; i++) {
      const [ax, ay] = outline[i] as [number, number];
      const [bx, by] = outline[(i + 1) % outline.length] as [number, number];
      const side = (bx - ax) * (py! - ay) - (px! - ax) * (by - ay);
      if (ay <= py! && by > py! && side > 0) winding++;
      if (ay > py! && by <= py! && side < 0) winding--;
      const length = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
      const t = Math.max(
        0,
        Math.min(1, ((px! - ax) * (bx - ax) + (py! - ay) * (by - ay)) / length),
      );
      best = Math.min(best, Math.hypot(px! - (ax + t * (bx - ax)), py! - (ay + t * (by - ay))));
    }
    return winding !== 0 ? 0 : best;
  }

  // A quick, small curve: a quarter circle of 3 mm radius drawn with 10 points, like the
  // bend of a handwritten "x" (iPad Safari may send few points for a fast stroke).
  const arc: StrokePoint[] = Array.from({ length: 10 }, (_, i) => {
    const angle = (i / 9) * (Math.PI / 2);
    return [3 * Math.cos(angle), 3 * Math.sin(angle), 0.5];
  });

  it.each([
    ['pen, while drawing', true, false],
    ['pen, finished', true, true],
    ['mouse, while drawing', false, false],
    ['mouse, finished', false, true],
  ])('covers every point of a short curve (%s)', (_name, pressure, finished) => {
    const outline = strokeOutline({ points: arc, width: 0.5, pressure }, finished);
    for (const point of arc) expect(distanceToOutline(outline, point)).toBeLessThan(0.05);
  });
});
