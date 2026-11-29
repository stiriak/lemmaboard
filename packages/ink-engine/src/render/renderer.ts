/**
 * Draws on three stacked <canvas> layers:
 *
 *   paper  – the sheet and its pattern; redrawn when zooming or scrolling
 *   ink    – all finished strokes; redrawn when zooming, scrolling or when strokes change
 *   live   – only the stroke being drawn right now (or the eraser, the laser trail, the
 *            lasso's loop and frame, and strokes being moved); redrawn on every pen movement
 *   debug  – only while the debug overlay is on: every contact (debug-overlay.ts)
 *
 * While writing, only the small live layer changes, which keeps the pen fast even on a page
 * full of ink. Everything is drawn from vectors at the current zoom, so ink stays sharp.
 */
import {
  compareSortKeys,
  type Element,
  type InkColour,
  type PaperTemplate,
  type Stroke,
} from '@lemmaboard/schema';
import { toPage, type Camera, type Viewport } from '../camera.ts';
import { cornerPoint, CORNERS, type Transform } from '../geometry/lasso.ts';
import type { Box } from '../paper/geometry.ts';
import { paperPattern, type LineKind } from '../paper/templates.ts';
import { outlineToPath, strokeOutline, type OutlineInput } from '../stroke/outline.ts';
import { pressureVaries } from '../stroke/smooth.ts';
import { LaserTrail, type LaserPoint } from '../tools/laser.ts';
import type { Contact } from '../input/contact-log.ts';
import { drawContacts } from './debug-overlay.ts';
import { pencilGrain } from './pencil.ts';

/** Colours, as CSS colour strings. The web app takes them from its light or dark tokens. */
export interface Appearance {
  /** Whether the paper is light or dark (the highlighter blends differently). */
  tone: 'light' | 'dark';
  inkColour(colour: InkColour): string;
  highlighterColour(colour: InkColour): string;
  /** How strongly highlighting covers the paper (0–1). */
  highlighterOpacity: number;
  laser: string;
  /** The lasso's loop and the frame around a selection. */
  selection: string;
  paper: string;
  pageBorder: string;
  lines: Record<LineKind, string>;
}

export interface Scene {
  camera: Camera;
  viewport: Viewport;
  /** Fixed page size in mm, or null for an infinite page. */
  page: { width: number; height: number } | null;
  template: PaperTemplate;
  appearance: Appearance;
}

/** Line widths of the paper pattern, in CSS pixels (the same at every zoom). */
const LINE_WIDTH_PX: Record<LineKind, number> = {
  fine: 0.75,
  normal: 1,
  strong: 1.5,
  margin: 1.25,
};

/** The corner handles of a selection frame, in CSS pixels. */
const HANDLE_SIZE_PX = 12;

/** What the lasso shows on the live layer. */
export interface LassoView {
  loop: readonly { x: number; y: number }[] | null;
  /** The frame around the selection (already moved or resized), or null. */
  frame: Box | null;
  /** Selected strokes being moved or resized (empty when not dragging). */
  moving: readonly Element[];
  transform: Transform;
}

/** Lines closer than this many CSS pixels are left out of the pattern. */
const MIN_PATTERN_SPACING_PX = 4;

interface CachedStroke {
  path: Path2D;
  box: Box;
}

export class Renderer {
  readonly paper: HTMLCanvasElement;
  readonly ink: HTMLCanvasElement;
  readonly live: HTMLCanvasElement;
  private pixelRatio = 1;
  /** The debug overlay's canvas, only while it is switched on. */
  private debug: HTMLCanvasElement | null = null;
  private readonly container: HTMLElement;
  /** Outlines are computed once per stroke (perfect-freehand is the slow part). */
  private cache = new WeakMap<Stroke, CachedStroke>();

  constructor(container: HTMLElement) {
    this.container = container;
    this.paper = layer(container);
    this.ink = layer(container);
    this.live = layer(container);
  }

  destroy(): void {
    this.paper.remove();
    this.ink.remove();
    this.live.remove();
    this.debug?.remove();
  }

  /** Adds or removes the debug overlay's canvas (on top of the others). */
  setDebugLayer(on: boolean): void {
    if (on && !this.debug) {
      this.debug = layer(this.container);
      this.debug.width = this.live.width;
      this.debug.height = this.live.height;
    } else if (!on && this.debug) {
      this.debug.remove();
      this.debug = null;
    }
  }

  /** The debug overlay: contacts in screen px (not page mm, so it ignores zoom and scroll). */
  drawDebug(
    contacts: readonly Contact[],
    newest: readonly Contact[],
    now: number,
    appearance: Appearance,
  ): void {
    if (!this.debug) return;
    const ctx = context(this.debug);
    ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
    ctx.clearRect(0, 0, this.debug.width, this.debug.height);
    drawContacts(ctx, contacts, newest, now, {
      accepted: appearance.selection,
      rejected: appearance.laser,
      panel: appearance.paper,
      text: appearance.inkColour('okabe:black'),
    });
  }

  /** Canvases have real pixels: on a "retina" screen 2 or 3 per CSS pixel, for sharp lines. */
  resize(viewport: Viewport, pixelRatio: number): void {
    this.pixelRatio = pixelRatio;
    for (const canvas of [this.paper, this.ink, this.live, ...(this.debug ? [this.debug] : [])]) {
      canvas.width = Math.max(1, Math.round(viewport.width * pixelRatio));
      canvas.height = Math.max(1, Math.round(viewport.height * pixelRatio));
    }
  }

  drawPaper(scene: Scene): void {
    const ctx = this.begin(this.paper, scene.camera);
    const { camera, page, appearance } = scene;
    const visible = visibleBox(scene);
    ctx.fillStyle = appearance.paper;
    if (page) {
      ctx.fillRect(0, 0, page.width, page.height);
    } else {
      ctx.fillRect(
        visible.left,
        visible.top,
        visible.right - visible.left,
        visible.bottom - visible.top,
      );
    }

    const pattern = paperPattern({
      template: scene.template,
      page,
      visible,
      minSpacing: MIN_PATTERN_SPACING_PX / camera.scale,
    });
    const byKind = new Map<LineKind, Path2D>();
    for (const line of pattern.lines) {
      let path = byKind.get(line.kind);
      if (!path) byKind.set(line.kind, (path = new Path2D()));
      path.moveTo(line.x1, line.y1);
      path.lineTo(line.x2, line.y2);
    }
    for (const [kind, path] of byKind) {
      ctx.strokeStyle = appearance.lines[kind];
      ctx.lineWidth = LINE_WIDTH_PX[kind] / camera.scale;
      ctx.stroke(path);
    }
    if (pattern.dots.length > 0) {
      const radius = Math.max(0.3, 1 / camera.scale);
      const dots = new Path2D();
      for (const { x, y } of pattern.dots) {
        dots.moveTo(x + radius, y);
        dots.arc(x, y, radius, 0, 2 * Math.PI);
      }
      ctx.fillStyle = appearance.lines.normal;
      ctx.fill(dots);
    }

    if (page) {
      ctx.strokeStyle = appearance.pageBorder;
      ctx.lineWidth = 1 / camera.scale;
      ctx.strokeRect(0, 0, page.width, page.height);
    }
  }

  /** Redraws all finished strokes, in drawing order. */
  drawInk(scene: Scene, elements: readonly Element[]): void {
    const ctx = this.begin(this.ink, scene.camera);
    this.onPage(ctx, scene, () => this.paintStrokes(ctx, scene, sortForDrawing(elements)));
  }

  /** Draws new strokes on top of the ink already there (cheaper than redrawing everything). */
  drawInkOnTop(scene: Scene, strokes: readonly Element[]): void {
    const ctx = this.continue(this.ink, scene.camera);
    this.onPage(ctx, scene, () => this.paintStrokes(ctx, scene, sortForDrawing(strokes)));
  }

  /** The stroke being drawn, or nothing. */
  drawLive(scene: Scene, stroke: (OutlineInput & { colour: InkColour }) | null): void {
    const ctx = this.begin(this.live, scene.camera);
    // A highlighter being drawn lies on top of the ink (its own layer). Blending it with what is
    // below ("multiply" on light paper, "screen" on dark) keeps the ink visible through it until
    // it moves behind the ink when it is finished.
    const marker = stroke?.tool === 'highlighter';
    this.live.style.mixBlendMode = marker
      ? scene.appearance.tone === 'dark'
        ? 'screen'
        : 'multiply'
      : '';
    if (!stroke || stroke.points.length === 0) return;
    this.onPage(ctx, scene, () => {
      this.paintStroke(ctx, scene, stroke, new Path2D(outlineToPath(strokeOutline(stroke, false))));
    });
  }

  /**
   * The laser trail: each piece fades with its age. A soft glow makes it visible on every
   * paper and on a projector.
   */
  drawLaser(scene: Scene, points: readonly LaserPoint[], now: number): void {
    const ctx = this.begin(this.live, scene.camera);
    this.live.style.mixBlendMode = '';
    // Flat ends: where two runs of different strength meet, round ends would overlap as a dot.
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4 / scene.camera.scale; // 4 CSS px at every zoom
    ctx.strokeStyle = scene.appearance.laser;
    ctx.shadowColor = scene.appearance.laser;
    ctx.shadowBlur = 8 * this.pixelRatio;
    // Pieces of about the same strength are drawn as one line: drawn one by one, their round
    // ends would overlap at every joint and the trail would look beaded.
    const level = (time: number) => Math.ceil(LaserTrail.strength(time, now) * 10) / 10;
    let i = 0;
    while (i < points.length) {
      const alpha = level(points[i]!.time);
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      const first = points[i]!;
      const before = first.start || i === 0 ? first : points[i - 1]!;
      ctx.moveTo(before.x, before.y);
      ctx.lineTo(first.x, first.y);
      i++;
      while (i < points.length && !points[i]!.start && level(points[i]!.time) === alpha) {
        ctx.lineTo(points[i]!.x, points[i]!.y);
        i++;
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  }

  /** The eraser's outline where it is (or nothing), so you can see what it will touch. */
  drawEraser(scene: Scene, centre: { x: number; y: number } | null, radius: number): void {
    const ctx = this.begin(this.live, scene.camera);
    this.live.style.mixBlendMode = '';
    if (!centre) return;
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, radius, 0, 2 * Math.PI);
    ctx.lineWidth = 1.5 / scene.camera.scale;
    ctx.strokeStyle = scene.appearance.pageBorder;
    ctx.stroke();
  }

  /**
   * The lasso: the loop being drawn, or the frame with its corner handles around the selection.
   * While the selection is moved or resized, its strokes are drawn here with the movement (the
   * ink layer leaves them out), so dragging stays fast however many strokes are selected.
   */
  drawSelection(scene: Scene, lasso: LassoView): void {
    const ctx = this.begin(this.live, scene.camera);
    this.live.style.mixBlendMode = '';
    const px = 1 / scene.camera.scale; // one CSS pixel in mm
    if (lasso.moving.length > 0) {
      const { origin, scale, dx, dy } = lasso.transform;
      ctx.save();
      ctx.translate(origin.x + dx, origin.y + dy);
      ctx.scale(scale, scale);
      ctx.translate(-origin.x, -origin.y);
      for (const element of sortForDrawing(lasso.moving)) {
        this.paintStroke(ctx, scene, element, this.outline(element).path);
      }
      ctx.restore();
    }
    ctx.strokeStyle = scene.appearance.selection;
    ctx.lineWidth = 1.5 * px;
    ctx.setLineDash([6 * px, 4 * px]);
    if (lasso.loop && lasso.loop.length > 1) {
      ctx.beginPath();
      ctx.moveTo(lasso.loop[0]!.x, lasso.loop[0]!.y);
      for (const p of lasso.loop) ctx.lineTo(p.x, p.y);
      ctx.closePath(); // shows the loop as it will be closed
      ctx.stroke();
    }
    const frame = lasso.frame;
    if (frame) {
      ctx.strokeRect(frame.left, frame.top, frame.right - frame.left, frame.bottom - frame.top);
      ctx.setLineDash([]);
      const size = HANDLE_SIZE_PX * px;
      ctx.fillStyle = scene.appearance.paper;
      for (const corner of CORNERS) {
        const c = cornerPoint(frame, corner);
        ctx.fillRect(c.x - size / 2, c.y - size / 2, size, size);
        ctx.strokeRect(c.x - size / 2, c.y - size / 2, size, size);
      }
    }
    ctx.setLineDash([]);
  }

  private paintStrokes(ctx: CanvasRenderingContext2D, scene: Scene, elements: readonly Element[]) {
    const visible = visibleBox(scene);
    for (const element of elements) {
      const { path, box } = this.outline(element);
      const offScreen =
        box.right < visible.left ||
        box.left > visible.right ||
        box.bottom < visible.top ||
        box.top > visible.bottom;
      if (offScreen) continue;
      this.paintStroke(ctx, scene, element, path);
    }
  }

  /** Fills one stroke's outline in the way of its tool. */
  private paintStroke(
    ctx: CanvasRenderingContext2D,
    scene: Scene,
    stroke: OutlineInput & { colour: InkColour },
    path: Path2D,
  ): void {
    const { appearance, camera } = scene;
    if (stroke.tool === 'highlighter') {
      ctx.globalAlpha = appearance.highlighterOpacity;
      ctx.fillStyle = appearance.highlighterColour(stroke.colour);
    } else if (stroke.tool === 'pencil') {
      // Lighter than a pen; with real pressure, darker the harder it was pressed.
      ctx.globalAlpha = pressureVaries(stroke.points) ? 0.55 + 0.4 * averagePressure(stroke) : 0.85;
      ctx.fillStyle = pencilGrain(
        ctx,
        appearance.inkColour(stroke.colour),
        camera.scale * this.pixelRatio,
      );
    } else {
      ctx.fillStyle = appearance.inkColour(stroke.colour);
    }
    ctx.fill(path);
    ctx.globalAlpha = 1;
  }

  private outline(stroke: Stroke): CachedStroke {
    let cached = this.cache.get(stroke);
    if (!cached) {
      cached = { path: new Path2D(outlineToPath(strokeOutline(stroke))), box: strokeBox(stroke) };
      this.cache.set(stroke, cached);
    }
    return cached;
  }

  /** Clears a canvas and sets it up so that drawing happens in page millimetres. */
  private begin(canvas: HTMLCanvasElement, camera: Camera): CanvasRenderingContext2D {
    const ctx = context(canvas);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    return this.continue(canvas, camera);
  }

  /** Like `begin`, but keeps what is already drawn. */
  private continue(canvas: HTMLCanvasElement, camera: Camera): CanvasRenderingContext2D {
    const ctx = context(canvas);
    const r = this.pixelRatio;
    // From mm to real pixels: scale by (CSS px per mm × pixels per CSS px), then move.
    ctx.setTransform(camera.scale * r, 0, 0, camera.scale * r, camera.x * r, camera.y * r);
    return ctx;
  }

  /**
   * On a fixed-size page, ink beyond the edge is not shown (it is still saved): `draw` runs
   * with the page as a clipping area.
   *
   * The clipping area must be removed again afterwards (`save` … `restore`). A canvas keeps it
   * until then, and a new `clip()` only shrinks the old one: after zooming out and back in, only
   * the part of the page that fitted the small view stayed visible (owner's test, 2026-11-28).
   */
  private onPage(ctx: CanvasRenderingContext2D, scene: Scene, draw: () => void): void {
    ctx.save();
    try {
      if (scene.page) {
        ctx.beginPath();
        ctx.rect(0, 0, scene.page.width, scene.page.height);
        ctx.clip();
      }
      draw();
    } finally {
      ctx.restore();
    }
  }
}

function layer(container: HTMLElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.style.position = 'absolute';
  canvas.style.inset = '0';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.pointerEvents = 'none'; // the container receives all input
  container.append(canvas);
  return canvas;
}

function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot draw on a canvas.');
  return ctx;
}

/** The part of the page that is on screen, in mm. */
export function visibleBox(scene: Pick<Scene, 'camera' | 'viewport'>): Box {
  const topLeft = toPage(scene.camera, { x: 0, y: 0 });
  const bottomRight = toPage(scene.camera, { x: scene.viewport.width, y: scene.viewport.height });
  return { left: topLeft.x, top: topLeft.y, right: bottomRight.x, bottom: bottomRight.y };
}

/**
 * Highlighters first (they lie behind all ink), then lower sort keys first; equal keys (two
 * devices drawing at once) by ID, so all devices agree.
 */
export function sortForDrawing(elements: readonly Element[]): Element[] {
  const layer = (e: Element) => (e.tool === 'highlighter' ? 0 : 1);
  return [...elements].sort(
    (a, b) =>
      layer(a) - layer(b) || compareSortKeys(a.z, b.z) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

function averagePressure(stroke: OutlineInput): number {
  let total = 0;
  for (const point of stroke.points) total += point[2];
  return total / Math.max(1, stroke.points.length);
}

function strokeBox(stroke: Stroke): Box {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const [x, y] of stroke.points) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  const margin = stroke.width; // the outline is at most about the width wider than the points
  return { left: left - margin, top: top - margin, right: right + margin, bottom: bottom + margin };
}
