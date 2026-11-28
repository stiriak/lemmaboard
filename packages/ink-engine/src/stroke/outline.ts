/**
 * From raw points to the shape that is filled on screen, using perfect-freehand.
 *
 * perfect-freehand draws a smooth outline around the points; with pressure, the line is wider
 * where the pen was pressed harder. Mouse and finger strokes get an even width.
 */
import type { StrokePoint } from '@lemmaboard/schema';
import { getStroke, type StrokeOptions } from 'perfect-freehand';

export interface OutlineInput {
  points: readonly StrokePoint[];
  /** Base width in mm. With pressure, a medium press (0.5) gives exactly this width. */
  width: number;
  pressure: boolean;
}

function options(stroke: OutlineInput, finished: boolean): StrokeOptions {
  return {
    size: stroke.width,
    // How much pressure changes the width: 0 = not at all.
    thinning: stroke.pressure ? 0.6 : 0,
    // Softens the outline's corners a little.
    smoothing: 0.5,
    // Evens out a shaky hand; higher values lag behind the pen, so keep it moderate.
    streamline: 0.35,
    simulatePressure: false,
    start: { cap: true, taper: 0 },
    end: { cap: true, taper: 0 },
    last: finished,
  };
}

/** The outline as a list of [x, y] points in mm (a closed polygon). */
export function strokeOutline(stroke: OutlineInput, finished = true): number[][] {
  return getStroke(stroke.points as StrokePoint[], options(stroke, finished));
}

/**
 * The outline as an SVG path ("M … Q … Z"), which `new Path2D()` understands. Curves through
 * the midpoints between outline points make the edge smooth instead of jagged.
 */
export function outlineToPath(outline: readonly number[][]): string {
  const count = outline.length;
  if (count < 2) return '';
  const point = (i: number) => outline[i % count] as [number, number];
  const [x0, y0] = point(0);
  const [x1, y1] = point(1);
  const parts = [
    `M${fmt(x0)},${fmt(y0)}`,
    `Q${fmt(x1)},${fmt(y1)} ${fmt((x1 + point(2)[0]) / 2)},${fmt((y1 + point(2)[1]) / 2)}`,
  ];
  for (let i = 2; i < count; i++) {
    const [ax, ay] = point(i);
    const [bx, by] = point(i + 1);
    parts.push(`${fmt(ax)},${fmt(ay)} ${fmt((ax + bx) / 2)},${fmt((ay + by) / 2)}`);
  }
  parts.push('Z');
  return parts.join(' ');
}

function fmt(value: number): string {
  return (Math.round(value * 1000) / 1000).toString();
}
