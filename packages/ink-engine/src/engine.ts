/**
 * The ink engine: everything that happens inside the drawing area of a page.
 *
 * The web app creates one per open page, gives it a <div>, and then only says what to show
 * (`setPage`, `setElements`, `setAppearance`) and which tool to use (`setTool`, `setPen`,
 * `setEraser`). Everything done on the page (a stroke drawn, an erase, a lasso change, undo,
 * redo) comes back as page changes through `onChanges`, for the app to save (see
 * `EngineOptions`). The engine keeps the undo history of the page while it is open, and the
 * lasso's selection (the app's buttons call `deleteSelection`, `paste`, ... on it).
 *
 * No React in here (spec), so the same engine can run in a native app later.
 */
import {
  applyPageChanges,
  emptyPageContent,
  type Element,
  type PageChange,
  type InkColour,
  type PaperSize,
  type PaperTemplate,
  type Stroke,
  type StrokePoint,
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
import { inkBox, transformBox, transformElement, IDENTITY } from './geometry/lasso.ts';
import { History, type EditStep } from './history.ts';
import { listenToInput } from './input/dom-input.ts';
import { InputPipeline, type PalmOptions } from './input/input-pipeline.ts';
import type { InputAction, PointerSample } from './input/input-router.ts';
import { Renderer, sortForDrawing, type Appearance, type Scene } from './render/renderer.ts';
import {
  NO_PRESSURE,
  appendPoint,
  finishPoints,
  minDistanceFor,
  roundPoint,
} from './stroke/points.ts';
import { EraserGesture, type EraserSettings } from './tools/eraser.ts';
import { LaserTrail } from './tools/laser.ts';
import { LassoTool, addStep, deleteStep, recolourStep, type LassoReach } from './tools/lasso.ts';

/** A finished stroke before the app has given it an ID and a place in the drawing order. */
export interface StrokeDraft {
  tool: Stroke['tool'];
  colour: InkColour;
  width: number;
  pressure: boolean;
  points: StrokePoint[];
}

type Layer = 'paper' | 'ink' | 'live' | 'debug';

export interface Pen {
  colour: InkColour;
  width: number;
}

/** The tool for the pen tip, the mouse and a drawing finger. (A pen's eraser end always erases.) */
export type Tool = 'pen' | 'pencil' | 'highlighter' | 'eraser' | 'laser' | 'lasso';

/** Lasso sizes on screen (CSS px), the same at every zoom. */
const LASSO_PADDING_PX = 8;
/** Grabbing a corner handle: 22 px around it, a 44 px target for a finger or pen. */
const LASSO_HANDLE_REACH_PX = 22;
/** Duplicates appear this far right of and below the original (mm). */
const DUPLICATE_OFFSET_MM = 5;

/** Eraser sizes: a circle of this diameter on screen (CSS px), whatever the zoom. */
export const ERASER_SIZES_PX = { small: 10, medium: 24, large: 48 } as const;
export type EraserSize = keyof typeof ERASER_SIZES_PX;

export interface Eraser extends EraserSettings {
  size: EraserSize;
}

export interface EngineOptions {
  /**
   * A stroke is finished: return it complete, with an ID and a place in the drawing order
   * (`z`). The engine shows it at once and passes it on through `onChanges`.
   */
  newStroke(draft: StrokeDraft): Stroke;
  /** Something changed on the page (drawn, erased, undone, redone): save these changes. */
  onChanges(changes: PageChange[]): void;
  /** How many strokes the lasso has selected (0 = none), whenever that changes. */
  onSelectionChange?(count: number): void;
  /** Whether undo and redo are possible now (for the buttons). */
  onHistoryChange?(state: { canUndo: boolean; canRedo: boolean }): void;
  /** Called when the zoom level changes (1 = 100 %). */
  onZoomChange?(zoom: number): void;
  /** A pen touched the screen (once per engine): the app may switch pen-first mode on. */
  onPenUsed?(): void;
}

export class InkEngine {
  private readonly renderer: Renderer;
  private readonly input: InputPipeline;
  private readonly stopListening: () => void;
  private readonly resizeObserver: ResizeObserver;

  private viewport: Viewport = { width: 0, height: 0 };
  private camera: Camera = startOfInfinitePage();
  private page: { width: number; height: number } | null = null;
  private template: PaperTemplate = 'blank';
  private sizeKey = '';
  private elements: readonly Element[] = [];
  private pen: Pen = { colour: 'okabe:black', width: 0.6 };
  private tool: Tool = 'pen';
  private eraser: Eraser = { mode: 'stroke', size: 'medium', highlighterOnly: false };
  private readonly history = new History();
  private appearance: Appearance = {
    tone: 'light',
    inkColour: () => '#000',
    highlighterColour: () => '#ff0',
    highlighterOpacity: 0.35,
    laser: '#f00',
    selection: '#0072b2',
    paper: '#fff',
    pageBorder: '#ccc',
    lines: { fine: '#ddd', normal: '#bbb', strong: '#999', margin: '#d55' },
  };

  /** The stroke being drawn. */
  private current: (StrokeDraft & { lastSeen: StrokePoint | null }) | null = null;
  /** The eraser gesture going on (instead of `current`). */
  private erasing: EraserGesture | null = null;
  /** The laser pointer's trail (fades by itself; never saved). */
  private readonly laser = new LaserTrail();
  private laserDown = false;
  private readonly lasso = new LassoTool();
  /** Where a mouse or pen hovers over the drawing area (CSS px), for pasting; null outside. */
  private pointer: Point | null = null;
  /** The live layer showed a laser trail in the last frame. */
  private laserShown = false;
  private dirty: Record<Layer, boolean> = { paper: false, ink: false, live: false, debug: false };
  private frame = 0;
  /** The view before the latest touches on probation (palm rejection may take them back). */
  private viewBeforeTouch: Camera = this.camera;

  private readonly container: HTMLElement;
  private readonly options: EngineOptions;

  constructor(container: HTMLElement, options: EngineOptions) {
    this.container = container;
    this.options = options;
    prepareContainer(container);
    this.renderer = new Renderer(container);
    this.input = new InputPipeline({
      actions: (actions) => this.handle(actions),
      logChanged: () => this.invalidate('debug'),
      penUsed: () => this.options.onPenUsed?.(),
      rememberView: () => (this.viewBeforeTouch = this.camera),
      restoreView: () => this.moveCamera(this.viewBeforeTouch),
    });
    this.stopListening = listenToInput(container, {
      down: (sample) => this.input.down(sample),
      move: (samples) => this.input.move(samples),
      up: (id) => this.input.up(id),
      cancel: (id) => this.input.cancel(id),
      wheelZoom: (factor, around) => this.moveCamera(zoomAt(this.camera, factor, around)),
      wheelPan: (dx, dy) => this.moveCamera(panBy(this.camera, dx, dy)),
      hover: (at) => (this.pointer = at),
      spaceChanged: (held) => {
        this.input.setSpaceHeld(held);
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
    // Selected strokes that are gone (undone, erased on another device) leave the selection.
    if (this.lasso.keepOnly(elements)) this.selectionChanged();
    if (this.lasso.selection.size > 0) this.invalidate('live'); // the frame follows the strokes
    if (elements.length === before.length && elements.every((e, i) => e === before[i])) return;
    // Only new strokes added at the end: draw just those on top instead of everything.
    const appended = elements.length > before.length && before.every((e, i) => e === elements[i]);
    // A new highlighter belongs behind the ink: everything is drawn again in the right order.
    const behind = elements.slice(before.length).some((e) => e.tool === 'highlighter');
    if (appended && !behind && !this.dirty.ink) {
      this.renderer.drawInkOnTop(this.scene(), elements.slice(before.length));
    } else {
      this.invalidate('ink');
    }
  }

  setPen(pen: Pen): void {
    this.pen = pen;
  }

  setTool(tool: Tool): void {
    this.tool = tool;
    if (tool !== 'lasso') this.clearSelection();
  }

  setEraser(eraser: Eraser): void {
    this.eraser = eraser;
  }

  /** Takes back the last thing done on this page (while it is open). */
  undo(): void {
    if (this.busy) return; // not in the middle of a stroke
    this.apply(this.history.undo());
  }

  redo(): void {
    if (this.busy) return;
    this.apply(this.history.redo());
  }

  private get busy(): boolean {
    return this.current !== null || this.erasing !== null || this.lasso.busy;
  }

  // ── The lasso's selection (for the app's buttons and shortcuts) ─────────

  get selectionCount(): number {
    return this.lasso.selection.size;
  }

  /** The selected strokes, in drawing order (for copying). */
  selectedElements(): Element[] {
    return sortForDrawing(this.lasso.selectedElements(this.elements));
  }

  clearSelection(): void {
    if (this.lasso.selection.size === 0 && !this.lasso.busy) return;
    this.lasso.clear();
    this.selectionChanged();
    this.invalidate('ink', 'live');
  }

  deleteSelection(): void {
    if (this.busy) return;
    const step = deleteStep(this.lasso.selectedElements(this.elements));
    if (!step) return;
    this.lasso.clear();
    this.commit(step);
    this.selectionChanged();
  }

  recolourSelection(colour: InkColour): void {
    if (this.busy) return;
    const step = recolourStep(this.lasso.selectedElements(this.elements), colour);
    if (step) this.commit(step);
  }

  /** A copy of the selection, a little to the right and below; the copy is then selected. */
  duplicateSelection(): void {
    if (this.busy) return;
    this.addCopies(this.selectedElements(), {
      x: DUPLICATE_OFFSET_MM,
      y: DUPLICATE_OFFSET_MM,
    });
  }

  /**
   * Adds copies of `elements` (from the clipboard) with new IDs on top of everything, centred
   * where the mouse or pen is over the page (`'pointer'`) or in the middle of the view; the
   * copies are then selected.
   */
  paste(elements: readonly Element[], where: 'pointer' | 'centre'): void {
    if (this.busy) return;
    const box = inkBox(elements);
    if (!box) return;
    const screen =
      where === 'pointer' && this.pointer
        ? this.pointer
        : { x: this.viewport.width / 2, y: this.viewport.height / 2 };
    const target = toPage(this.camera, screen);
    this.addCopies(sortForDrawing(elements), {
      x: target.x - (box.left + box.right) / 2,
      y: target.y - (box.top + box.bottom) / 2,
    });
  }

  private addCopies(elements: readonly Element[], shift: Point): void {
    if (elements.length === 0) return;
    const moved = { ...IDENTITY, dx: shift.x, dy: shift.y };
    // In drawing order, so each new stroke's sort key lands above the one before.
    const added = elements.map((element) => {
      const { tool, colour, width, pressure, points } = transformElement(element, moved);
      return this.options.newStroke({ tool, colour, width, pressure, points });
    });
    this.lasso.select(added.map((e) => e.id));
    this.commit(addStep(added)!);
    this.selectionChanged();
  }

  /** A lasso action: show it at once, remember it for undo and hand it to the app. */
  private commit(step: EditStep): void {
    this.setElements(
      applyPageChanges({ ...emptyPageContent(), elements: [...this.elements] }, step.changes)
        .elements,
    );
    this.record(step);
    this.invalidate('live');
  }

  private selectionChanged(): void {
    this.options.onSelectionChange?.(this.lasso.selection.size);
  }

  /**
   * The debug overlay (a developer setting): every pen, finger and mouse contact with its kind,
   * size and pressure, and whether it was accepted or ignored, and why.
   */
  setDebugOverlay(on: boolean): void {
    if (on === (this.input.log !== null)) return;
    this.input.setDebugLog(on);
    this.renderer.setDebugLayer(on);
    this.invalidate('debug');
  }

  /** "Draw with finger": one finger draws (finger drawing mode, no hold-back of touches). */
  setFingerDraws(fingerDraws: boolean): void {
    this.input.setFingerDraws(fingerDraws);
  }

  /** Palm rejection: pen-first mode, hold-back time, palm size, writing-hand zone. */
  setPalmRejection(options: Partial<PalmOptions>): void {
    this.input.setPalm(options);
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
          if (action.eraser || this.tool === 'eraser') this.startErasing(action.sample);
          else if (this.tool === 'laser') this.startLaser(action.sample);
          else if (this.tool === 'lasso') this.startLasso(action.sample);
          else this.startStroke(action.sample);
          break;
        case 'stroke-move':
          if (this.erasing) {
            for (const sample of action.samples) this.erase(sample);
          } else if (this.laserDown) {
            for (const sample of action.samples) this.laser.add(toPage(this.camera, sample), now());
          } else if (this.lasso.busy) {
            for (const sample of action.samples) this.lasso.move(toPage(this.camera, sample));
          } else {
            for (const sample of action.samples) this.addSample(sample);
          }
          this.invalidate('live');
          break;
        case 'stroke-end':
          if (this.erasing) this.finishErasing();
          else if (this.laserDown)
            this.laserDown = false; // the trail fades by itself
          else if (this.lasso.busy) this.finishLasso();
          else this.finishStroke();
          break;
        case 'stroke-cancel':
          this.current = null;
          this.laserDown = false;
          if (this.lasso.busy) {
            this.lasso.cancel();
            this.selectionChanged();
            this.invalidate('ink');
          }
          if (this.erasing) {
            this.erasing = null; // nothing was sent yet: the page is as before
            this.invalidate('ink');
          }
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
        case 'undo':
          this.undo();
          break;
        case 'redo':
          this.redo();
          break;
      }
    }
  }

  private startStroke(sample: PointerSample): void {
    const tool = this.tool === 'pencil' || this.tool === 'highlighter' ? this.tool : 'pen';
    this.current = {
      tool,
      colour: this.pen.colour,
      width: this.pen.width,
      // Only pens report real pressure; a mouse always says 0.5, a finger 0 or 0.5. A highlighter
      // has an even width, like a real marker.
      pressure: sample.kind === 'pen' && tool !== 'highlighter',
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
    const finished = this.options.newStroke({
      tool: stroke.tool,
      colour: stroke.colour,
      width: stroke.width,
      pressure: stroke.pressure,
      points: stroke.points,
    });
    this.setElements([...this.elements, finished]);
    this.invalidate('live');
    this.record({
      changes: [{ op: 'add', element: finished }],
      undo: [{ op: 'remove', id: finished.id }],
    });
  }

  // ── Laser pointer ────────────────────────────────────────────────────────

  private startLaser(sample: PointerSample): void {
    this.laserDown = true;
    this.laser.begin();
    this.laser.add(toPage(this.camera, sample), now());
    this.invalidate('live');
  }

  // ── Lasso ────────────────────────────────────────────────────────────────

  private lassoReach(): LassoReach {
    return {
      padding: LASSO_PADDING_PX / this.camera.scale,
      handle: LASSO_HANDLE_REACH_PX / this.camera.scale,
    };
  }

  private startLasso(sample: PointerSample): void {
    this.lasso.down(toPage(this.camera, sample), this.elements, this.lassoReach());
    this.selectionChanged(); // a new loop ends the old selection
    // Moving or resizing: the ink layer leaves the selected strokes out (the live layer shows
    // them moving).
    this.invalidate('ink', 'live');
  }

  private finishLasso(): void {
    const step = this.lasso.up(this.elements);
    if (step) this.commit(step);
    else this.invalidate('ink', 'live');
    this.selectionChanged();
  }

  // ── Erasing ──────────────────────────────────────────────────────────────

  private startErasing(sample: PointerSample): void {
    this.erasing = new EraserGesture(this.elements, this.eraser);
    this.erase(sample);
    this.invalidate('live');
  }

  private erase(sample: PointerSample): void {
    const radius = ERASER_SIZES_PX[this.eraser.size] / 2 / this.camera.scale;
    if (this.erasing?.moveTo(toPage(this.camera, sample), radius)) this.invalidate('ink');
  }

  private finishErasing(): void {
    const gesture = this.erasing;
    this.erasing = null;
    this.invalidate('live');
    const step = gesture?.result();
    if (!gesture || !step) return;
    // Show the result at once; the app's copy follows when it has the changes.
    this.setElements(gesture.elements());
    this.record(step);
  }

  // ── Undo history ─────────────────────────────────────────────────────────

  /** Something new was done: remember it for undo and hand it to the app for saving. */
  private record(step: EditStep): void {
    this.history.push(step);
    this.options.onChanges(step.changes);
    this.historyChanged();
  }

  /** Applies undo or redo changes here and hands them to the app. */
  private apply(changes: PageChange[] | null): void {
    if (!changes) return;
    this.setElements(
      applyPageChanges({ ...emptyPageContent(), elements: [...this.elements] }, changes).elements,
    );
    this.options.onChanges(changes);
    this.historyChanged();
  }

  private historyChanged(): void {
    this.options.onHistoryChange?.({
      canUndo: this.history.canUndo,
      canRedo: this.history.canRedo,
    });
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

  /** The ink layer's strokes: while erasing, what is left; while dragging a selection, the rest. */
  private inkToDraw(): readonly Element[] {
    if (this.erasing) return this.erasing.elements();
    if (this.lasso.dragging) {
      const selected = this.lasso.selection;
      return this.elements.filter((e) => !selected.has(e.id));
    }
    return this.elements;
  }

  private drawLasso(scene: Scene): void {
    const transform = this.lasso.transform;
    const frame = this.lasso.frame(this.elements, this.lassoReach().padding);
    this.renderer.drawSelection(scene, {
      loop: this.lasso.loop,
      frame: frame && transformBox(frame, transform),
      moving: this.lasso.dragging ? this.lasso.selectedElements(this.elements) : [],
      transform,
    });
  }

  private draw(): void {
    this.frame = 0;
    const scene = this.scene();
    if (this.dirty.paper) this.renderer.drawPaper(scene);
    // While erasing, the page shows what is erased so far.
    if (this.dirty.ink) this.renderer.drawInk(scene, this.inkToDraw());
    if (this.dirty.live) {
      const trail = this.laser.visible(now());
      this.laserShown = trail.length > 0;
      if (this.erasing) {
        const radius = ERASER_SIZES_PX[this.eraser.size] / 2 / this.camera.scale;
        this.renderer.drawEraser(scene, this.erasing.position, radius);
      } else if (trail.length > 0) {
        this.renderer.drawLaser(scene, trail, now());
      } else if (this.lasso.loop || this.lasso.selection.size > 0) {
        this.drawLasso(scene);
      } else {
        this.renderer.drawLive(scene, this.current);
      }
    }
    let contactsShown = false;
    const log = this.input.log;
    if (this.dirty.debug && log) {
      const contacts = log.visible(now());
      contactsShown = contacts.length > 0;
      this.renderer.drawDebug(contacts, log.newest(8), now(), this.appearance);
    }
    this.dirty = { paper: false, ink: false, live: false, debug: false };
    // Lifted contacts fade out: draw the overlay again in the next frame while any are shown.
    if (contactsShown) this.invalidate('debug');
    // A laser trail is fading: draw it again in the next frame. One more frame after it was
    // last seen clears the layer.
    if (this.laserShown) this.invalidate('live');
  }
}

const now = () => performance.now();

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
