/**
 * Paper templates as geometry: which lines and dots to draw for the visible part of a page.
 * Pure maths in millimetres, no canvas, so it is tested and PDF export (Phase 8) can reuse it.
 *
 * Measurements (docs/phase-3a-plan.md): lined 8 mm with a margin line, grid 5 mm, dotted 5 mm,
 * graph 1 mm with stronger 5 mm and 10 mm lines, isometric 5 mm triangles, Cornell = lined
 * with a 60 mm cue column and a 50 mm summary area. Patterns line up with the page's top-left
 * corner, so they look the same whatever part is visible.
 */
import type { PaperTemplate } from '@lemmaboard/schema';
import { familyLine, intersect, lineNumbers, type Box, type Segment } from './geometry.ts';

export const LINE_SPACING_MM = 8;
/** Lined paper on a fixed page: the first line, and the space kept free at the bottom. */
export const LINED_TOP_MM = 24;
export const LINED_BOTTOM_MM = 8;
export const MARGIN_LINE_X_MM = 25;
export const GRID_MM = 5;
export const DOT_MM = 5;
export const ISOMETRIC_SIDE_MM = 5;
export const CORNELL_CUE_WIDTH_MM = 60;
export const CORNELL_SUMMARY_HEIGHT_MM = 50;

/** How a line is drawn: graph paper has three strengths, lined paper a coloured margin. */
export type LineKind = 'fine' | 'normal' | 'strong' | 'margin';

export interface PatternLine extends Segment {
  kind: LineKind;
}

export interface Pattern {
  lines: PatternLine[];
  dots: { x: number; y: number }[];
}

export interface PatternRequest {
  template: PaperTemplate;
  /** The page size in mm, or null for an infinite page. */
  page: { width: number; height: number } | null;
  /** The part of the page that is visible, in mm. */
  visible: Box;
  /**
   * Lines or dots closer together than this (in mm) are left out: when zoomed far out they
   * would only make a grey blur, and there would be far too many to draw.
   */
  minSpacing: number;
}

const EMPTY: Pattern = { lines: [], dots: [] };

export function paperPattern({ template, page, visible, minSpacing }: PatternRequest): Pattern {
  const pageBox = page ? { left: 0, top: 0, right: page.width, bottom: page.height } : null;
  const area = pageBox ? intersect(visible, pageBox) : visible;
  if (!area) return EMPTY;

  switch (template) {
    case 'blank':
      return EMPTY;
    case 'lined':
      return lined(area, pageBox, minSpacing);
    case 'grid':
      return {
        lines: [
          ...family(0, GRID_MM, area, minSpacing, 'normal'),
          ...family(90, GRID_MM, area, minSpacing, 'normal'),
        ],
        dots: [],
      };
    case 'dotted':
      return { lines: [], dots: DOT_MM < minSpacing ? [] : dots(area) };
    case 'graph':
      return {
        lines: [...graphLines(0, area, minSpacing), ...graphLines(90, area, minSpacing)],
        dots: [],
      };
    case 'isometric': {
      // A grid of equilateral triangles: three families of lines, 60° apart.
      const spacing = (ISOMETRIC_SIDE_MM * Math.sqrt(3)) / 2;
      return {
        lines: [90, 30, 150].flatMap((angle) => family(angle, spacing, area, minSpacing, 'normal')),
        dots: [],
      };
    }
    case 'cornell':
      // Cornell needs the page edges; on an infinite page it is simply lined.
      return pageBox ? cornell(area, pageBox, minSpacing) : lined(area, null, minSpacing);
  }
}

/** All lines of one family that cross the box, or none if they are too close together. */
function family(angle: number, spacing: number, box: Box, minSpacing: number, kind: LineKind) {
  if (spacing < minSpacing) return [];
  const lines: PatternLine[] = [];
  const { first, last } = lineNumbers(angle, spacing, box);
  for (let k = first; k <= last; k++) {
    const line = familyLine(angle, spacing, k, box);
    if (line) lines.push({ ...line, kind });
  }
  return lines;
}

/** Graph paper: every 1 mm, stronger every 5 mm, strongest every 10 mm. */
function graphLines(angle: number, box: Box, minSpacing: number): PatternLine[] {
  const step = minSpacing <= 1 ? 1 : minSpacing <= 5 ? 5 : 10;
  if (step < minSpacing) return [];
  const lines: PatternLine[] = [];
  const { first, last } = lineNumbers(angle, step, box);
  for (let k = first; k <= last; k++) {
    const millimetres = Math.abs(k * step);
    const kind: LineKind =
      millimetres % 10 === 0 ? 'strong' : millimetres % 5 === 0 ? 'normal' : 'fine';
    const line = familyLine(angle, step, k, box);
    if (line) lines.push({ ...line, kind });
  }
  return lines;
}

function lined(area: Box, page: Box | null, minSpacing: number): Pattern {
  // On a fixed page the lines leave space at the top (for a title) and the bottom.
  const writingArea = page
    ? intersect(area, { ...page, top: LINED_TOP_MM - 0.01, bottom: page.bottom - LINED_BOTTOM_MM })
    : area;
  const lines = writingArea ? family(0, LINE_SPACING_MM, writingArea, minSpacing, 'normal') : [];
  if (area.left <= MARGIN_LINE_X_MM && MARGIN_LINE_X_MM <= area.right) {
    lines.push({
      x1: MARGIN_LINE_X_MM,
      y1: area.top,
      x2: MARGIN_LINE_X_MM,
      y2: area.bottom,
      kind: 'margin',
    });
  }
  return { lines, dots: [] };
}

function cornell(area: Box, page: Box, minSpacing: number): Pattern {
  const summaryTop = page.bottom - CORNELL_SUMMARY_HEIGHT_MM;
  const writingArea = intersect(area, {
    ...page,
    top: LINED_TOP_MM - 0.01,
    bottom: page.bottom - LINED_BOTTOM_MM,
  });
  const lines = writingArea ? family(0, LINE_SPACING_MM, writingArea, minSpacing, 'normal') : [];
  // The cue column (keywords, questions) on the left, from the first line to the summary.
  const cue = {
    x1: CORNELL_CUE_WIDTH_MM,
    y1: LINED_TOP_MM,
    x2: CORNELL_CUE_WIDTH_MM,
    y2: summaryTop,
  };
  // The summary area across the bottom.
  const summary = { x1: page.left, y1: summaryTop, x2: page.right, y2: summaryTop };
  for (const line of [cue, summary]) {
    const clipped = clipToBox(line, area);
    if (clipped) lines.push({ ...clipped, kind: 'strong' });
  }
  return { lines, dots: [] };
}

/** Cuts a horizontal or vertical segment to the box. */
function clipToBox(line: Segment, box: Box): Segment | null {
  const x1 = Math.max(Math.min(line.x1, line.x2), box.left);
  const x2 = Math.min(Math.max(line.x1, line.x2), box.right);
  const y1 = Math.max(Math.min(line.y1, line.y2), box.top);
  const y2 = Math.min(Math.max(line.y1, line.y2), box.bottom);
  return x1 <= x2 && y1 <= y2 ? { x1, y1, x2, y2 } : null;
}

function dots(box: Box): { x: number; y: number }[] {
  const result: { x: number; y: number }[] = [];
  for (let y = Math.ceil(box.top / DOT_MM) * DOT_MM; y <= box.bottom; y += DOT_MM) {
    for (let x = Math.ceil(box.left / DOT_MM) * DOT_MM; x <= box.right; x += DOT_MM) {
      result.push({ x, y });
    }
  }
  return result;
}
