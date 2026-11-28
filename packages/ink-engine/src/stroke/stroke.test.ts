import type { StrokePoint } from '@lemmaboard/schema';
import { describe, expect, it } from 'vitest';
import { outlineToPath, strokeOutline } from './outline.ts';
import { appendPoint, finishPoints, minDistanceFor, roundPoint } from './points.ts';
import { pressureVaries, smoothPoints } from './smooth.ts';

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

  // A real pen's pressure always varies a little.
  const around = (p: number) => Array.from({ length: 20 }, (_, i) => p + (i % 2) * 0.01);

  it('is wider where the pen is pressed harder', () => {
    const soft = strokeOutline({ points: line(around(0.2)), width: 1, pressure: true });
    const hard = strokeOutline({ points: line(around(0.9)), width: 1, pressure: true });
    expect(thickness(hard)).toBeGreaterThan(thickness(soft) * 1.5);
  });

  it('has the chosen width when a pen sends the same pressure everywhere (owner’s stylus)', () => {
    const outline = strokeOutline({ points: line(Array(20).fill(0.12)), width: 1, pressure: true });
    expect(thickness(outline)).toBeCloseTo(1, 1);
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

describe('curves through points far apart (owner’s iPad test, 2026-11-28)', () => {
  // A circle of 5 mm radius with only 8 points, like a fast "o" on the iPad (points ~4 mm apart).
  const radius = 5;
  const circle: StrokePoint[] = Array.from({ length: 9 }, (_, i) => {
    const angle = (i / 8) * 2 * Math.PI;
    return [radius * Math.cos(angle), radius * Math.sin(angle), 0.5];
  });

  it('stay close to the curve the pen drew, instead of cutting straight across', () => {
    const smooth = smoothPoints(circle);
    expect(smooth.length).toBeGreaterThan(circle.length * 5);
    // Straight lines between the points would be up to 0.38 mm inside the circle. In the
    // middle the curve is much closer; the first and last piece have no neighbour to follow,
    // so they are less exact (but still better than straight).
    for (const [x, y] of smooth) {
      const error = Math.abs(Math.hypot(x, y) - radius);
      const nearEnds = Math.abs(Math.atan2(y, x)) < Math.PI / 4 + 1e-9;
      expect(error).toBeLessThan(nearEnds ? 0.3 : 0.05);
    }
  });

  it('pass through every recorded point, in order', () => {
    const smooth = smoothPoints(circle);
    let at = 0;
    for (const point of circle) {
      at = smooth.findIndex((p, i) => i >= at && p[0] === point[0] && p[1] === point[1]);
      expect(at).toBeGreaterThanOrEqual(0);
    }
  });

  it('do not overshoot at a sharp turn (the tip of a "v")', () => {
    const v: StrokePoint[] = [
      [0, 0, 0.5],
      [2, 6, 0.5],
      [4, 0, 0.5],
    ];
    for (const [, y] of smoothPoints(v)) expect(y).toBeLessThanOrEqual(6 + 1e-9);
  });

  it('leave points that are close together alone', () => {
    const close: StrokePoint[] = [
      [0, 0, 0.5],
      [0.2, 0, 0.5],
      [0.4, 0.1, 0.5],
    ];
    expect(smoothPoints(close)).toEqual(close);
  });

  it('change pressure evenly between two points', () => {
    const smooth = smoothPoints([
      [0, 0, 0.2],
      [2, 0, 0.6],
      [4, 0, 0.6],
    ]);
    const between = smooth.filter(([x]) => x > 0 && x < 2).map(([, , p]) => p);
    expect(between.every((p, i) => i === 0 || p >= between[i - 1]!)).toBe(true);
  });

  it('tell real pressure from a pen that always sends the same value', () => {
    expect(pressureVaries(line3([0.12, 0.12, 0.12]))).toBe(false);
    expect(pressureVaries(line3([0.3, 0.31, 0.35]))).toBe(true);
  });
});

function line3(pressures: number[]): StrokePoint[] {
  return pressures.map((p, i) => [i, 0, p]);
}
