import { describe, expect, it } from 'vitest';
import { GESTURE_MIN_PX, isDeliberate } from './gestures.ts';

const p = (x: number, y: number) => ({ x, y });

describe('deliberate gestures', () => {
  it('one finger: at once', () => {
    expect(isDeliberate([p(0, 0)], [p(1, 0)])).toBe(true);
  });

  it('two fingers: only after moving far enough', () => {
    expect(isDeliberate([p(0, 0), p(60, 0)], [p(0, 9), p(60, 9)])).toBe(false);
    expect(isDeliberate([p(0, 0), p(60, 0)], [p(0, GESTURE_MIN_PX), p(60, GESTURE_MIN_PX)])).toBe(
      true,
    );
  });

  it('two fingers moving the same way scroll', () => {
    expect(isDeliberate([p(0, 0), p(60, 0)], [p(0, 20), p(60, 22)])).toBe(true);
  });

  it('two fingers that hardly move do nothing', () => {
    expect(isDeliberate([p(0, 0), p(60, 0)], [p(2, 3), p(61, 2)])).toBe(false);
  });

  it('one finger of two moving alone (distance unchanged) is not a scroll', () => {
    // It moves round the other finger: the middle moves, but only one finger did.
    expect(isDeliberate([p(0, 0), p(60, 0)], [p(0, 0), p(59, 9)])).toBe(false);
  });

  it('fingers moving apart or together zoom', () => {
    expect(isDeliberate([p(0, 0), p(60, 0)], [p(-6, 0), p(66, 0)])).toBe(true);
    expect(isDeliberate([p(0, 0), p(60, 0)], [p(0, 0), p(48, 0)])).toBe(true);
  });

  it('fingers moving opposite ways without zooming are no gesture', () => {
    // Rotating around their middle: the distance stays, the directions oppose.
    expect(isDeliberate([p(0, 0), p(60, 0)], [p(0, 12), p(60, -12)])).toBe(false);
  });
});
