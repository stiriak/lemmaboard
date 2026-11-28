/**
 * The camera: which part of the page is visible, and how big.
 *
 * Page coordinates are millimetres; screen coordinates are CSS pixels inside the drawing area.
 * A point on the page appears on screen at `mm * scale + offset`:
 *
 *     screenX = pageX * scale + x        pageX = (screenX - x) / scale
 *
 * `scale` is "CSS pixels per millimetre". 100 % zoom is real size on a 96 dpi screen.
 * All functions here return a new camera instead of changing the one they get, so they are
 * easy to test and the engine always knows the old and the new value.
 */

export interface Camera {
  /** CSS pixels per millimetre. */
  scale: number;
  /** Where the page's (0, 0) is on screen, in CSS pixels. */
  x: number;
  y: number;
}

export interface Point {
  x: number;
  y: number;
}

/** The size of the drawing area in CSS pixels. */
export interface Viewport {
  width: number;
  height: number;
}

/** 96 CSS pixels per inch, 25.4 mm per inch. */
export const PX_PER_MM_AT_100 = 96 / 25.4;
export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 8;

/** Space around a fixed-size page, in CSS pixels, when fitted or scrolled to its edge. */
export const PAGE_MARGIN_PX = 24;

/** The zoom level as a factor of real size (1 = 100 %). */
export function zoomOf(camera: Camera): number {
  return camera.scale / PX_PER_MM_AT_100;
}

export function toPage(camera: Camera, screen: Point): Point {
  return { x: (screen.x - camera.x) / camera.scale, y: (screen.y - camera.y) / camera.scale };
}

export function toScreen(camera: Camera, page: Point): Point {
  return { x: page.x * camera.scale + camera.x, y: page.y * camera.scale + camera.y };
}

export function panBy(camera: Camera, dx: number, dy: number): Camera {
  return { ...camera, x: camera.x + dx, y: camera.y + dy };
}

/**
 * Zooms by `factor` around a point on screen (the mouse pointer or the middle between two
 * fingers): the bit of the page under that point stays under it.
 */
export function zoomAt(camera: Camera, factor: number, around: Point): Camera {
  const min = MIN_ZOOM * PX_PER_MM_AT_100;
  const max = MAX_ZOOM * PX_PER_MM_AT_100;
  const scale = Math.min(max, Math.max(min, camera.scale * factor));
  const anchor = toPage(camera, around);
  return { scale, x: around.x - anchor.x * scale, y: around.y - anchor.y * scale };
}

/** A camera that shows the whole width of the page, scrolled to its top. */
export function fitWidth(pageWidthMm: number, viewport: Viewport): Camera {
  const available = Math.max(1, viewport.width - 2 * PAGE_MARGIN_PX);
  const min = MIN_ZOOM * PX_PER_MM_AT_100;
  const max = MAX_ZOOM * PX_PER_MM_AT_100;
  const scale = Math.min(max, Math.max(min, available / pageWidthMm));
  return { scale, x: (viewport.width - pageWidthMm * scale) / 2, y: PAGE_MARGIN_PX };
}

/** For infinite pages: a comfortable starting view at 100 %, with (0, 0) near the top left. */
export function startOfInfinitePage(): Camera {
  return { scale: PX_PER_MM_AT_100, x: PAGE_MARGIN_PX, y: PAGE_MARGIN_PX };
}

/**
 * Keeps a fixed-size page in view: a page smaller than the window is centred, a bigger one
 * can be scrolled until its edge (plus a margin) reaches the window's edge, but no further.
 * Infinite pages are not limited, so they never call this.
 */
export function keepPageInView(
  camera: Camera,
  page: { width: number; height: number },
  viewport: Viewport,
): Camera {
  return {
    scale: camera.scale,
    x: clampAxis(camera.x, page.width * camera.scale, viewport.width),
    y: clampAxis(camera.y, page.height * camera.scale, viewport.height),
  };
}

function clampAxis(offset: number, pageSize: number, viewSize: number): number {
  if (pageSize + 2 * PAGE_MARGIN_PX <= viewSize) return (viewSize - pageSize) / 2;
  const highest = PAGE_MARGIN_PX; // page's start edge just inside the window
  const lowest = viewSize - pageSize - PAGE_MARGIN_PX; // page's end edge just inside
  return Math.min(highest, Math.max(lowest, offset));
}
