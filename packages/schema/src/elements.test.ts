import { describe, expect, it } from 'vitest';
import { MAX_STROKE_POINTS, strokeSchema } from './elements.ts';

const stroke = {
  id: '0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b',
  type: 'stroke',
  z: 'a0',
  tool: 'pen',
  colour: 'okabe:black',
  width: 0.35,
  pressure: false,
  points: [[0, 0, 0.5]],
};

describe('stroke element', () => {
  it('accepts a valid stroke (a single point is a dot)', () => {
    expect(strokeSchema.safeParse(stroke).success).toBe(true);
  });

  it.each([
    ['no points', { points: [] }],
    [
      'too many points',
      { points: Array.from({ length: MAX_STROKE_POINTS + 1 }, () => [0, 0, 0.5]) },
    ],
    ['a point with two numbers', { points: [[1, 2]] }],
    ['pressure above 1', { points: [[1, 2, 1.5]] }],
    ['a coordinate far off the page', { points: [[1e9, 2, 0.5]] }],
    ['a coordinate that is not a number', { points: [[Number.NaN, 2, 0.5]] }],
    ['a hex colour', { colour: '#ff0000' }],
    ['a width of 0', { width: 0 }],
    ['an unknown tool', { tool: 'spray' }],
    ['a bad sort key', { z: '' }],
  ])('refuses %s', (_name, change) => {
    expect(strokeSchema.safeParse({ ...stroke, ...change }).success).toBe(false);
  });
});
