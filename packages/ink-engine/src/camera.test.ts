import { describe, expect, it } from 'vitest';
import {
  MAX_ZOOM,
  MIN_ZOOM,
  PAGE_MARGIN_PX,
  PX_PER_MM_AT_100,
  fitWidth,
  keepPageInView,
  panBy,
  toPage,
  toScreen,
  zoomAt,
  zoomOf,
  type Camera,
} from './camera.ts';

const camera: Camera = { scale: 4, x: 100, y: 50 };

describe('camera', () => {
  it('converts between screen and page and back', () => {
    const page = toPage(camera, { x: 140, y: 90 });
    expect(page).toEqual({ x: 10, y: 10 });
    expect(toScreen(camera, page)).toEqual({ x: 140, y: 90 });
  });

  it('zooms around a point, which stays where it was', () => {
    const around = { x: 300, y: 200 };
    const before = toPage(camera, around);
    const zoomed = zoomAt(camera, 2, around);
    expect(zoomed.scale).toBe(8);
    const after = toPage(zoomed, around);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it('keeps the zoom between its limits', () => {
    expect(zoomOf(zoomAt(camera, 1000, { x: 0, y: 0 }))).toBeCloseTo(MAX_ZOOM);
    expect(zoomOf(zoomAt(camera, 0.0001, { x: 0, y: 0 }))).toBeCloseTo(MIN_ZOOM);
  });

  it('pans', () => {
    expect(panBy(camera, -10, 5)).toEqual({ scale: 4, x: 90, y: 55 });
  });

  it('fits the page width into the window, at the top', () => {
    const fitted = fitWidth(210, { width: 1000, height: 700 });
    expect(210 * fitted.scale).toBeCloseTo(1000 - 2 * PAGE_MARGIN_PX);
    expect(fitted.x).toBeCloseTo(PAGE_MARGIN_PX);
    expect(fitted.y).toBe(PAGE_MARGIN_PX);
  });

  it('does not fit beyond the zoom limits (a tiny page on a huge screen)', () => {
    expect(zoomOf(fitWidth(50, { width: 10_000, height: 700 }))).toBeCloseTo(MAX_ZOOM);
  });

  describe('keeping a fixed page in view', () => {
    const page = { width: 210, height: 297 };
    const viewport = { width: 800, height: 600 };

    it('centres a page smaller than the window', () => {
      const small = { scale: 1, x: -500, y: 900 };
      expect(keepPageInView(small, page, viewport)).toEqual({ scale: 1, x: 295, y: 151.5 });
    });

    it('stops scrolling at the page edges', () => {
      const big = { scale: PX_PER_MM_AT_100 * 2, x: 0, y: 0 };
      const height = page.height * big.scale;
      expect(keepPageInView({ ...big, y: 5000 }, page, viewport).y).toBe(PAGE_MARGIN_PX);
      expect(keepPageInView({ ...big, y: -5000 }, page, viewport).y).toBeCloseTo(
        viewport.height - height - PAGE_MARGIN_PX,
      );
      expect(keepPageInView({ ...big, y: -100 }, page, viewport).y).toBe(-100);
    });
  });
});
