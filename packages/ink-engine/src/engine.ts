/**
 * The ink engine: everything that happens inside the drawing area of a page.
 *
 * The web app creates one per open page, gives it a <div>, and then only says what to show
 * (`setPage`, `setElements`, `setAppearance`) and which pen to use (`setPen`). When a stroke is
 * finished, the engine calls `onStrokeFinished` with its points; the app gives it an ID and a
 * place in the drawing order, saves it, and hands it back (see `EngineOptions`).
 *
 * No React in here (spec), so the same engine can run in a native app later.
 */
import type {
  Element,
  PaletteColour,
  PaperSize,
  PaperTemplate,
  Stroke,
  StrokePoint,
} from '@lemmaboard/schema';
import {
  fitWidth,
  keepPageInView,
  panBy,
  startOfInfinitePage,
  toPage,
  zoomAt,
  zoomOf,
  type Camera,
  type Point,
  type Viewport,
} from './camera.ts';
import { listenToInput } from './input/dom-input.ts';
import { InputRouter, type InputAction, type PointerSample } from './input/input-router.ts';
import { Renderer, type Appearance, type Scene } from './render/renderer.ts';
import {
  NO_PRESSURE,
  appendPoint,
  finishPoints,
  minDistanceFor,
  roundPoint,
} from './stroke/points.ts';

/** A finished stroke before the app has given it an ID and a place in the drawing order. */
export interface StrokeDraft {
  tool: 'pen';
  colour: PaletteColour;
  width: number;
  pressure: boolean;
  points: StrokePoint[];
}

type Layer = 'paper' | 'ink' | 'live';

export interface Pen {
  colour: PaletteColour;
  width: number;
}

export interface EngineOptions {
  /**
   * Called when a stroke is finished. Return the complete stroke (with `id` and `z`): the
   * engine shows it at once, so there is no flicker before `setElements` brings it back.
   */
  onStrokeFinished(draft: StrokeDraft): Stroke;
  /** Called when the zoom level changes (1 = 100 %). */
  onZoomChange?(zoom: number): void;
}

export class InkEngine {
  private readonly renderer: Renderer;
  private readonly router = new InputRouter({ fingerDraws: false, spaceHeld: false });
  private readonly stopListening: () => void;
  private readonly resizeObserver: ResizeObserver;

  private viewport: Viewport = { width: 0, height: 0 };
  private camera: Camera = startOfInfinitePage();
  private page: { width: number; height: number } | null = null;
  private template: PaperTemplate = 'blank';
  private sizeKey = '';
  private elements: readonly Element[] = [];
  private pen: Pen = { colour: 'okabe:black', width: 0.6 };
  private appearance: Appearance = {
    inkColour: () => '#000',
    paper: '#fff',
    pageBorder: '#ccc',
    lines: { fine: '#ddd', normal: '#bbb', strong: '#999', margin: '#d55' },
  };

  /** The stroke being drawn. */
  private current: (StrokeDraft & { lastSeen: StrokePoint | null }) | null = null;
  private dirty: Record<Layer, boolean> = { paper: false, ink: false, live: false };
  private frame = 0;

  private readonly container: HTMLElement;
  private readonly options: EngineOptions;

  constructor(container: HTMLElement, options: EngineOptions) {
    this.container = container;
    this.options = options;
    prepareContainer(container);
    this.renderer = new Renderer(container);
    this.stopListening = listenToInput(container, {
      down: (sample) => this.handle(this.router.down(sample)),
      move: (samples) => this.handle(this.router.move(samples)),
      up: (id) => this.handle(this.router.up(id)),
      cancel: (id) => this.handle(this.router.cancel(id)),
      wheelZoom: (factor, around) => this.moveCamera(zoomAt(this.camera, factor, around)),
      wheelPan: (dx, dy) => this.moveCamera(panBy(this.camera, dx, dy)),
      spaceChanged: (held) => {
        this.router.update({ spaceHeld: held });
        container.style.cursor = held ? 'grab' : '';
      },
    });
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    this.stopListening();
    this.renderer.destroy();
  }

  // ── What the app tells the engine ────────────────────────────────────────

  /** The page's paper. A new size (or the first call) fits the page into the window again. */
  setPage(size: PaperSize, template: PaperTemplate): void {
    this.template = template;
    const key = JSON.stringify(size);
    if (key !== this.sizeKey) {
      this.sizeKey = key;
      this.page = size.kind === 'fixed' ? { width: size.width, height: size.height } : null;
      this.resetView();
    }
    this.invalidate('paper', 'ink');
  }

  /** Everything on the page. Pass the same element objects again where nothing changed. */
  setElements(elements: readonly Element[]): void {
    const before = this.elements;
    this.elements = elements;
    if (elements.length === before.length && elements.every((e, i) => e === before[i])) return;
    // Only new strokes added at the end: draw just those on top instead of everything.
    const appended = elements.length > before.length && before.every((e, i) => e === elements[i]);
    if (appended && !this.dirty.ink) {
      this.renderer.drawInkOnTop(this.scene(), elements.slice(before.length));
    } else {
      this.invalidate('ink');
    }
  }

  setPen(pen: Pen): void {
    this.pen = pen;
  }

  setFingerDraws(fingerDraws: boolean): void {
    this.router.update({ fingerDraws });
  }

  /** Colours for light or dark mode. Stored colours never change; only how they look. */
  setAppearance(appearance: Appearance): void {
    this.appearance = appearance;
    this.invalidate('paper', 'ink', 'live');
  }

  get zoom(): number {
    return zoomOf(this.camera);
  }

  /** Zooms around the middle of the drawing area (buttons, Ctrl+= / Ctrl+−). */
  zoomBy(factor: number): void {
    this.moveCamera(
      zoomAt(this.camera, factor, { x: this.viewport.width / 2, y: this.viewport.height / 2 }),
    );
  }

  /** Fixed pages: fit the width, scrolled to the top. Infinite pages: back to the start at 100 %. */
  resetView(): void {
    this.moveCamera(this.page ? fitWidth(this.page.width, this.viewport) : startOfInfinitePage());
  }

  // ── Input ────────────────────────────────────────────────────────────────

  private handle(actions: InputAction[]): void {
    for (const action of actions) {
      switch (action.kind) {
        case 'stroke-start':
          this.startStroke(action.sample);
          break;
        case 'stroke-move':
          for (const sample of action.samples) this.addSample(sample);
          this.invalidate('live');
          break;
        case 'stroke-end':
          this.finishStroke();
          break;
        case 'stroke-cancel':
          this.current = null;
          this.invalidate('live');
          break;
        case 'pan':
          this.moveCamera(panBy(this.camera, action.dx, action.dy));
          break;
        case 'pinch':
          this.moveCamera(
            zoomAt(panBy(this.camera, action.dx, action.dy), action.factor, action.around),
          );
          break;
      }
    }
  }

  private startStroke(sample: PointerSample): void {
    this.current = {
      tool: 'pen',
      colour: this.pen.colour,
      width: this.pen.width,
      // Only pens report real pressure; a mouse always says 0.5, a finger 0 or 0.5.
      pressure: sample.kind === 'pen',
      points: [],
      lastSeen: null,
    };
    this.addSample(sample);
    this.invalidate('live');
  }

  private addSample(sample: PointerSample): void {
    const stroke = this.current;
    if (!stroke) return;
    const at: Point = toPage(this.camera, sample);
    const point = roundPoint(at.x, at.y, stroke.pressure ? sample.pressure : NO_PRESSURE);
    stroke.lastSeen = point;
    appendPoint(stroke.points, point, minDistanceFor(this.camera.scale));
  }

  private finishStroke(): void {
    const stroke = this.current;
    this.current = null;
    if (!stroke) return;
    finishPoints(stroke.points, stroke.lastSeen);
    const finished = this.options.onStrokeFinished({
      tool: stroke.tool,
      colour: stroke.colour,
      width: stroke.width,
      pressure: stroke.pressure,
      points: stroke.points,
    });
    this.setElements([...this.elements, finished]);
    this.invalidate('live');
  }

  // ── Camera and drawing ───────────────────────────────────────────────────

  private moveCamera(camera: Camera): void {
    const before = this.camera.scale;
    this.camera = this.page ? keepPageInView(camera, this.page, this.viewport) : camera;
    if (this.camera.scale !== before) this.options.onZoomChange?.(this.zoom);
    this.invalidate('paper', 'ink', 'live');
  }

  private resize(): void {
    const rect = this.container.getBoundingClientRect();
    const first = this.viewport.width === 0;
    // A page fitted to the width stays fitted when the window changes (e.g. turning an iPad),
    // showing the same part of the page at the top.
    const wasFitted =
      !first &&
      this.page !== null &&
      Math.abs(this.camera.scale - fitWidth(this.page.width, this.viewport).scale) < 1e-6;
    this.viewport = { width: rect.width, height: rect.height };
    this.renderer.resize(this.viewport, window.devicePixelRatio || 1);
    if (first && rect.width > 0) {
      this.resetView();
    } else if (wasFitted && this.page) {
      const fitted = fitWidth(this.page.width, this.viewport);
      this.moveCamera({ ...fitted, y: (this.camera.y * fitted.scale) / this.camera.scale });
    } else {
      this.moveCamera(this.camera);
    }
    this.options.onZoomChange?.(this.zoom);
  }

  private scene(): Scene {
    return {
      camera: this.camera,
      viewport: this.viewport,
      page: this.page,
      template: this.template,
      appearance: this.appearance,
    };
  }

  /** Marks layers as out of date; they are redrawn once, in the next screen frame. */
  private invalidate(...layers: Layer[]): void {
    for (const name of layers) this.dirty[name] = true;
    if (this.frame === 0) this.frame = requestAnimationFrame(() => this.draw());
  }

  private draw(): void {
    this.frame = 0;
    const scene = this.scene();
    if (this.dirty.paper) this.renderer.drawPaper(scene);
    if (this.dirty.ink) this.renderer.drawInk(scene, this.elements);
    if (this.dirty.live) this.renderer.drawLive(scene, this.current);
    this.dirty = { paper: false, ink: false, live: false };
  }
}

/** Switches off the browser's own touch behaviour in the drawing area (spec, feature 1). */
function prepareContainer(container: HTMLElement): void {
  const style = container.style;
  if (getComputedStyle(container).position === 'static') style.position = 'relative';
  style.overflow = 'hidden';
  style.touchAction = 'none'; // no browser scrolling, pinch-zoom or double-tap zoom
  style.userSelect = 'none';
  style.setProperty('-webkit-user-select', 'none');
  style.setProperty('-webkit-touch-callout', 'none'); // no iOS long-press menu or magnifier
  style.overscrollBehavior = 'contain'; // no pull-to-refresh or bounce
}
