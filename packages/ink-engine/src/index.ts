// Everything the web app (or a later native app) may use from @lemmaboard/ink-engine.
export { InkEngine, type EngineOptions, type Pen, type StrokeDraft } from './engine.ts';
export { MAX_ZOOM, MIN_ZOOM } from './camera.ts';
export type { Appearance } from './render/renderer.ts';
export type { LineKind } from './paper/templates.ts';
