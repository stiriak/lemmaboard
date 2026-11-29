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
export type { PalmOptions } from './input/input-pipeline.ts';
export { PALM_DEFAULTS } from './input/palm-rejection.ts';
export { sortForDrawing } from './render/renderer.ts';
export { MAX_ZOOM, MIN_ZOOM } from './camera.ts';
export type { Appearance } from './render/renderer.ts';
export { MIN_INK_CONTRAST, contrastRatio, normaliseHex, readableInk } from './render/contrast.ts';
export type { LineKind } from './paper/templates.ts';
