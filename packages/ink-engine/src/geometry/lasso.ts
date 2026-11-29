/**
 * Geometry for the lasso: which strokes a loop selects, the frame around a selection, and
 * moving and resizing strokes. Everything is in page millimetres.
 */
import {
  MAX_COORDINATE_MM,
  MAX_STROKE_WIDTH_MM,
  MIN_STROKE_WIDTH_MM,
  type Element,
  type StrokePoint,
} from '@lemmaboard/schema';
import type { Point } from '../camera.ts';
import { roundPoint } from '../stroke/points.ts';
import { boxAround, boxesOverlap, type Box } from './hit.ts';

/** A stroke is selected when more than this share of its length lies inside the loop. */
export const SELECTED_SHARE = 0.5;

/** Long pieces of a stroke are measured in steps of at most this length (mm). */
const MEASURE_STEP_MM = 0.5;

/**
 * Is `p` inside the closed loop? (Even–odd rule: a ray from `p` to the right crosses the loop's
 * edge an odd number of times when `p` is inside. A loop that crosses itself still works.)
 */
export function insideLoop(p: Point, loop: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const a = loop[i]!;
    const b = loop[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

/** How much of the stroke's length (0–1) lies inside the loop. A single dot: 0 or 1. */
export function shareInside(points: readonly StrokePoint[], loop: readonly Point[]): number {
  if (points.length === 1) return insideLoop(at(points[0]!), loop) ? 1 : 0;
  let total = 0;
  let inside = 0;
  for (let i = 1; i < points.length; i++) {
    const a = at(points[i - 1]!);
    const b = at(points[i]!);
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length === 0) continue;
    // A long piece can start outside and end inside: test the middles of short steps.
    const steps = Math.ceil(length / MEASURE_STEP_MM);
    for (let s = 0; s < steps; s++) {
      const t = (s + 0.5) / steps;
      const middle = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      if (insideLoop(middle, loop)) inside += length / steps;
    }
    total += length;
  }
  // All points on one spot: treat it as a dot.
  return total === 0 ? (insideLoop(at(points[0]!), loop) ? 1 : 0) : inside / total;
}

/** The IDs of the elements the loop selects (most of their length inside). */
export function selectInLoop(elements: readonly Element[], loop: readonly Point[]): Set<string> {
  const selected = new Set<string>();
  if (loop.length < 3) return selected;
  const loopBox = boxAround(loop.map((p) => [p.x, p.y]));
  for (const element of elements) {
    if (!boxesOverlap(boxAround(element.points), loopBox)) continue;
    if (shareInside(element.points, loop) > SELECTED_SHARE) selected.add(element.id);
  }
  return selected;
}

/** The box around the ink of some elements (their points plus half their width), or null. */
export function inkBox(elements: readonly Element[]): Box | null {
  if (elements.length === 0) return null;
  let box: Box | null = null;
  for (const element of elements) {
    const own = boxAround(element.points, element.width / 2);
    box = box
      ? {
          left: Math.min(box.left, own.left),
          top: Math.min(box.top, own.top),
          right: Math.max(box.right, own.right),
          bottom: Math.max(box.bottom, own.bottom),
        }
      : own;
  }
  return box;
}

/**
 * Moving and resizing as one formula: a point p goes to origin + (p − origin) · scale + shift.
 * Moving: scale 1. Resizing from a corner: origin = the opposite corner, shift 0.
 */
export interface Transform {
  origin: Point;
  scale: number;
  dx: number;
  dy: number;
}

export const IDENTITY: Transform = { origin: { x: 0, y: 0 }, scale: 1, dx: 0, dy: 0 };

export function isIdentity(t: Transform): boolean {
  return t.scale === 1 && t.dx === 0 && t.dy === 0;
}

export function transformPoint(p: Point, t: Transform): Point {
  return {
    x: t.origin.x + (p.x - t.origin.x) * t.scale + t.dx,
    y: t.origin.y + (p.y - t.origin.y) * t.scale + t.dy,
  };
}

export function transformBox(box: Box, t: Transform): Box {
  const a = transformPoint({ x: box.left, y: box.top }, t);
  const b = transformPoint({ x: box.right, y: box.bottom }, t);
  return { left: a.x, top: a.y, right: b.x, bottom: b.y };
}

/**
 * The element moved or resized: same ID and place in the drawing order, new points. Resizing
 * also scales the width (like a picture), within the widths a stroke may have. Points are
 * rounded like drawn ones and kept within the page limits, so the result is always valid.
 */
export function transformElement(element: Element, t: Transform): Element {
  const points = element.points.map(([x, y, pressure]): StrokePoint => {
    const moved = transformPoint({ x, y }, t);
    return roundPoint(clampCoordinate(moved.x), clampCoordinate(moved.y), pressure);
  });
  const width =
    t.scale === 1
      ? element.width
      : Math.round(
          Math.min(MAX_STROKE_WIDTH_MM, Math.max(MIN_STROKE_WIDTH_MM, element.width * t.scale)) *
            100,
        ) / 100;
  return { ...element, points, width };
}

function clampCoordinate(value: number): number {
  return Math.max(-MAX_COORDINATE_MM, Math.min(MAX_COORDINATE_MM, value));
}

export type Corner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export const CORNERS: readonly Corner[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];

export function cornerPoint(box: Box, corner: Corner): Point {
  return {
    x: corner.endsWith('left') ? box.left : box.right,
    y: corner.startsWith('top') ? box.top : box.bottom,
  };
}

function oppositeCorner(corner: Corner): Corner {
  const vertical = corner.startsWith('top') ? 'bottom' : 'top';
  const horizontal = corner.endsWith('left') ? 'right' : 'left';
  return `${vertical}-${horizontal}`;
}

/** The corner handle within `reach` mm of `p` (the nearest one), or null. */
export function cornerAt(box: Box, p: Point, reach: number): Corner | null {
  let best: Corner | null = null;
  let bestDistance = reach;
  for (const corner of CORNERS) {
    const c = cornerPoint(box, corner);
    const distance = Math.hypot(p.x - c.x, p.y - c.y);
    if (distance <= bestDistance) {
      best = corner;
      bestDistance = distance;
    }
  }
  return best;
}

export function insideBox(p: Point, box: Box): boolean {
  return p.x >= box.left && p.x <= box.right && p.y >= box.top && p.y <= box.bottom;
}

/** A resized selection is never smaller than this (its longer side, in mm). */
export const MIN_RESIZED_MM = 2;
/** …and never more than this many times bigger in one drag. */
export const MAX_RESIZE_FACTOR = 20;

/**
 * Resizing by dragging `corner` of `box` by (dx, dy), keeping the proportions: the opposite
 * corner stays where it is, and the size follows how far the dragged corner moved along the
 * diagonal (so a sideways wobble does not change it).
 */
export function resizeTransform(box: Box, corner: Corner, dx: number, dy: number): Transform {
  const origin = cornerPoint(box, oppositeCorner(corner));
  const from = cornerPoint(box, corner);
  const diagonal = { x: from.x - origin.x, y: from.y - origin.y };
  const lengthSquared = diagonal.x ** 2 + diagonal.y ** 2;
  if (lengthSquared === 0) return { ...IDENTITY, origin };
  const to = { x: from.x + dx, y: from.y + dy };
  const along = ((to.x - origin.x) * diagonal.x + (to.y - origin.y) * diagonal.y) / lengthSquared;
  const longer = Math.max(box.right - box.left, box.bottom - box.top);
  // (A selection already smaller than that may stay as it is.)
  const smallest = longer > 0 ? Math.min(1, MIN_RESIZED_MM / longer) : 1;
  const scale = Math.min(MAX_RESIZE_FACTOR, Math.max(smallest, along));
  return { origin, scale, dx: 0, dy: 0 };
}

const at = (p: StrokePoint): Point => ({ x: p[0], y: p[1] });
