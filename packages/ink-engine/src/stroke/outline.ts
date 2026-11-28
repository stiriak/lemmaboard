/**
 * From raw points to the shape that is filled on screen, using perfect-freehand.
 *
 * perfect-freehand draws a smooth outline around the points; with pressure, the line is wider
 * where the pen was pressed harder. Mouse and finger strokes get an even width.
 */
import type { Stroke, StrokePoint } from '@lemmaboard/schema';
import { getStroke, type StrokeOptions } from 'perfect-freehand';
import { pressureVaries, smoothPoints } from './smooth.ts';

export interface OutlineInput {
  points: readonly StrokePoint[];
  /** Base width in mm. With pressure, a medium press (0.5) gives exactly this width. */
  width: number;
  pressure: boolean;
  /** Highlighters get an even width and flat ends, like a marker. Default: pen. */
  tool?: Stroke['tool'];
}

/**
 * perfect-freehand is made for screen pixels: some of its rules use fixed distances (it draws
 * the last 3 units of a stroke as a straight line, and skips the first `size` units). In mm,
 * 3 units are 3 mm: quick, short strokes like "=" or "+" came out mostly straight, with a
 * straight tail behind the pen (owner's iPad test). So it works in units of 1/50 mm, and the
 * outline is scaled back to mm afterwards.
 */
const UNITS_PER_MM = 50;

function options(stroke: OutlineInput, finished: boolean): StrokeOptions {
  // A pen that sends the same pressure everywhere has no real pressure: even width.
  const marker = stroke.tool === 'highlighter';
  const pressure = !marker && stroke.pressure && pressureVaries(stroke.points);
  return {
    size: stroke.width * UNITS_PER_MM,
    // How much pressure changes the width: 0 = not at all.
    thinning: pressure ? 0.6 : 0,
    // Softens the outline's corners a little.
    smoothing: 0.5,
    // Evening out a shaky hand makes the line lag behind the pen (and jump to the pen when it
    // is lifted). A pen is precise, so only a little for mouse and finger.
    streamline: stroke.pressure ? 0 : 0.15,
    simulatePressure: false,
    // Round ends for pen and pencil; flat ends for the highlighter.
    start: { cap: !marker, taper: 0 },
    end: { cap: !marker, taper: 0 },
    last: finished,
  };
}

/** The outline as a list of [x, y] points in mm (a closed polygon). */
export function strokeOutline(stroke: OutlineInput, finished = true): number[][] {
  // Curves instead of straight joins where the recorded points are far apart (smooth.ts).
  const scaled = smoothPoints(stroke.points).map(([x, y, pressure]) => [
    x * UNITS_PER_MM,
    y * UNITS_PER_MM,
    pressure,
  ]);
  return getStroke(scaled, options(stroke, finished)).map(([x, y]) => [
    x! / UNITS_PER_MM,
    y! / UNITS_PER_MM,
  ]);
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
