// Everything the web app (or a later native app) may use from @lemmaboard/ink-engine.
export {
  ERASER_SIZES_PX,
  InkEngine,
  type EngineOptions,
  type Eraser,
  type EraserSize,
  type Pen,
  type StrokeDraft,
  type Tool,
} from './engine.ts';
export type { EraserMode } from './tools/eraser.ts';
export { sortForDrawing } from './render/renderer.ts';
export { MAX_ZOOM, MIN_ZOOM } from './camera.ts';
export type { Appearance } from './render/renderer.ts';
export type { LineKind } from './paper/templates.ts';
