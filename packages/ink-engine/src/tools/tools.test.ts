import type { Stroke, StrokePoint } from '@lemmaboard/schema';
import { describe, expect, it } from 'vitest';
import { sortForDrawing } from '../render/renderer.ts';
import { strokeOutline } from '../stroke/outline.ts';
import { LASER_FADE_MS, LaserTrail } from './laser.ts';

function stroke(id: string, z: string, tool: Stroke['tool']): Stroke {
  return {
    id,
    type: 'stroke',
    z,
    tool,
    colour: 'okabe:black',
    width: 1,
    pressure: false,
    points: [[0, 0, 0.5]],
  };
}

const ID = (n: number) => `0193a1b2-c3d4-7e5f-8a9b-00000000000${n}`;

describe('drawing order', () => {
  it('puts every highlighter behind the ink, whatever was drawn first', () => {
    const ink = stroke(ID(1), 'a0', 'pen');
    const marker = stroke(ID(2), 'a1', 'highlighter');
    const pencil = stroke(ID(3), 'a2', 'pencil');
    const olderMarker = stroke(ID(4), 'Zz', 'highlighter');
    expect(sortForDrawing([ink, marker, pencil, olderMarker]).map((s) => s.id)).toEqual([
      ID(4),
      ID(2),
      ID(1),
      ID(3),
    ]);
  });
});

describe('highlighter outline', () => {
  const line = (pressures: number[]): StrokePoint[] => pressures.map((p, i) => [i, 0, p]);
  const thickness = (outline: number[][]) => {
    const ys = outline.map(([, y]) => y!);
    return Math.max(...ys) - Math.min(...ys);
  };

  it('has an even width, even with a real pen pressing harder and softer', () => {
    const soft = Array.from({ length: 20 }, (_, i) => 0.1 + (i % 2) * 0.01);
    const hard = Array.from({ length: 20 }, (_, i) => 0.9 + (i % 2) * 0.01);
    const a = strokeOutline({ points: line(soft), width: 5, pressure: true, tool: 'highlighter' });
    const b = strokeOutline({ points: line(hard), width: 5, pressure: true, tool: 'highlighter' });
    expect(thickness(a)).toBeCloseTo(5, 0);
    expect(thickness(b)).toBeCloseTo(thickness(a), 5);
  });

  it('has flat ends: it does not reach past its first and last point', () => {
    const outline = strokeOutline({
      points: line(Array(20).fill(0.5)),
      width: 5,
      pressure: false,
      tool: 'highlighter',
    });
    const xs = outline.map(([x]) => x!);
    // A round end would reach 2.5 mm (half the width) beyond the points (0 to 19).
    expect(Math.min(...xs)).toBeGreaterThan(-1);
    expect(Math.max(...xs)).toBeLessThan(20);
  });
});

describe('laser trail', () => {
  it('fades: a point is gone a second after it was drawn', () => {
    const trail = new LaserTrail();
    trail.begin();
    trail.add({ x: 0, y: 0 }, 0);
    trail.add({ x: 1, y: 0 }, 500);
    expect(trail.visible(600)).toHaveLength(2);
    expect(LaserTrail.strength(0, 600)).toBeCloseTo(0.4);
    // The first point is gone; the one left starts the line.
    expect(trail.visible(LASER_FADE_MS + 100)).toEqual([{ x: 1, y: 0, time: 500, start: true }]);
    expect(trail.visible(2000)).toEqual([]);
  });

  it('does not join lines across lifting the pen', () => {
    const trail = new LaserTrail();
    trail.begin();
    trail.add({ x: 0, y: 0 }, 0);
    trail.add({ x: 1, y: 0 }, 10);
    trail.begin();
    trail.add({ x: 5, y: 5 }, 20);
    expect(trail.visible(30).map((p) => p.start)).toEqual([true, false, true]);
  });
});
