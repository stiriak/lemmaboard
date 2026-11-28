import { describe, expect, it } from 'vitest';
import {
  CORNELL_CUE_WIDTH_MM,
  CORNELL_SUMMARY_HEIGHT_MM,
  LINED_TOP_MM,
  LINE_SPACING_MM,
  MARGIN_LINE_X_MM,
  paperPattern,
  type PatternRequest,
} from './templates.ts';

const a4 = { width: 210, height: 297 };
const wholeA4 = { left: -50, top: -50, right: 300, bottom: 400 };

function pattern(fields: Partial<PatternRequest>) {
  return paperPattern({
    template: 'blank',
    page: a4,
    visible: wholeA4,
    minSpacing: 0.5,
    ...fields,
  });
}

const horizontal = (lines: { y1: number; y2: number }[]) => lines.filter((l) => l.y1 === l.y2);
const vertical = <T extends { x1: number; x2: number }>(lines: T[]) =>
  lines.filter((l) => l.x1 === l.x2).sort((a, b) => a.x1 - b.x1);

describe('paper templates', () => {
  it('blank paper has nothing', () => {
    expect(pattern({ template: 'blank' })).toEqual({ lines: [], dots: [] });
  });

  it('lined paper: lines every 8 mm, leaving the top free, and a margin line', () => {
    const { lines } = pattern({ template: 'lined' });
    const rows = horizontal(lines.filter((l) => l.kind === 'normal')).map((l) => l.y1);
    expect(rows[0]).toBe(LINED_TOP_MM);
    expect(rows[1]! - rows[0]!).toBe(LINE_SPACING_MM);
    expect(Math.max(...rows)).toBeLessThanOrEqual(a4.height - 8);
    // Lines go from edge to edge of the page, not of the visible area.
    expect(lines[0]).toMatchObject({ x1: 0, x2: 210 });
    expect(lines.filter((l) => l.kind === 'margin')).toEqual([
      { x1: MARGIN_LINE_X_MM, y1: 0, x2: MARGIN_LINE_X_MM, y2: 297, kind: 'margin' },
    ]);
  });

  it('grid paper: 5 mm squares across the whole page', () => {
    const { lines } = pattern({ template: 'grid' });
    expect(horizontal(lines)).toHaveLength(60); // 0, 5, …, 295
    expect(vertical(lines)).toHaveLength(210 / 5 + 1); // 0, 5, …, 210
  });

  it('only returns what is visible', () => {
    const { lines } = pattern({
      template: 'grid',
      visible: { left: 100, top: 100, right: 120, bottom: 110 },
    });
    expect(horizontal(lines).map((l) => l.y1)).toEqual([100, 105, 110]);
    expect(lines.every((l) => l.x1 >= 100 && l.x2 <= 120 && l.y1 >= 100 && l.y2 <= 110)).toBe(true);
  });

  it('graph paper: three strengths of line, and the fine ones go when zoomed out', () => {
    const visible = { left: 0, top: 0, right: 20, bottom: 20 };
    const close = pattern({ template: 'graph', visible, minSpacing: 0.5 });
    const kinds = vertical(close.lines).map((l) => l.kind);
    expect(kinds.slice(0, 11)).toEqual([
      'strong',
      'fine',
      'fine',
      'fine',
      'fine',
      'normal',
      'fine',
      'fine',
      'fine',
      'fine',
      'strong',
    ]);
    const far = pattern({ template: 'graph', visible, minSpacing: 3 });
    expect(vertical(far.lines).map((l) => l.x1)).toEqual([0, 5, 10, 15, 20]);
    expect(pattern({ template: 'graph', visible, minSpacing: 20 }).lines).toEqual([]);
  });

  it('dotted paper: a dot every 5 mm, none when zoomed far out', () => {
    const visible = { left: 1, top: 1, right: 11, bottom: 11 };
    expect(pattern({ template: 'dotted', visible }).dots).toEqual([
      { x: 5, y: 5 },
      { x: 10, y: 5 },
      { x: 5, y: 10 },
      { x: 10, y: 10 },
    ]);
    expect(pattern({ template: 'dotted', visible, minSpacing: 6 }).dots).toEqual([]);
  });

  it('isometric paper: vertical lines and lines at 30° to the horizontal', () => {
    const { lines } = pattern({
      template: 'isometric',
      visible: { left: 0, top: 0, right: 50, bottom: 50 },
    });
    const angles = new Set(
      lines.map((l) => {
        const degrees = (Math.atan2(l.y2 - l.y1, l.x2 - l.x1) * 180) / Math.PI;
        return Math.round(((degrees % 180) + 180) % 180);
      }),
    );
    expect(angles).toEqual(new Set([30, 90, 150]));
    // Neighbouring vertical lines are one triangle height apart.
    const xs = vertical(lines)
      .map((l) => l.x1)
      .sort((a, b) => a - b);
    expect(xs[1]! - xs[0]!).toBeCloseTo((5 * Math.sqrt(3)) / 2);
  });

  it('Cornell paper: lined, with a cue column and a summary area', () => {
    const { lines } = pattern({ template: 'cornell' });
    const strong = lines.filter((l) => l.kind === 'strong');
    const summaryTop = a4.height - CORNELL_SUMMARY_HEIGHT_MM;
    expect(strong).toEqual([
      {
        x1: CORNELL_CUE_WIDTH_MM,
        y1: LINED_TOP_MM,
        x2: CORNELL_CUE_WIDTH_MM,
        y2: summaryTop,
        kind: 'strong',
      },
      { x1: 0, y1: summaryTop, x2: 210, y2: summaryTop, kind: 'strong' },
    ]);
    expect(lines.some((l) => l.kind === 'margin')).toBe(false);
  });

  it('Cornell on an infinite page is lined', () => {
    const request = { page: null, visible: { left: 0, top: 0, right: 100, bottom: 100 } };
    expect(pattern({ ...request, template: 'cornell' })).toEqual(
      pattern({ ...request, template: 'lined' }),
    );
  });

  it('infinite pages continue in every direction, also at negative positions', () => {
    const { lines } = pattern({
      template: 'lined',
      page: null,
      visible: { left: -100, top: -20, right: -50, bottom: 0 },
    });
    expect(horizontal(lines).map((l) => l.y1)).toEqual([-16, -8, 0]);
  });

  it('draws nothing when the page is out of view', () => {
    expect(
      pattern({ template: 'grid', visible: { left: 500, top: 0, right: 600, bottom: 100 } }),
    ).toEqual({
      lines: [],
      dots: [],
    });
  });
});
