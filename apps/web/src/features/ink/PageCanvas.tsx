/**
 * The drawing area of a page: hosts the ink engine (packages/ink-engine) and connects it to
 * the app: the page's paper and ink, the pen, light/dark colours, and saving new strokes.
 *
 * The engine is not React; this component creates it once per page and passes it every change
 * in a `useEffect` ("after drawing the screen, also tell the engine").
 */
import { InkEngine, type Eraser, type Pen, type Tool } from '@lemmaboard/ink-engine';
import {
  compareSortKeys,
  newId,
  paperTone,
  sortKeyBetween,
  type Element,
  type Page,
  type PageSummary,
  type Stroke,
} from '@lemmaboard/schema';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SHORTCUTS, useShortcut } from '../../shared/shortcuts.ts';
import { useAppliedTheme } from '../../theme/theme.ts';
import { readAppearance } from './appearance.ts';
import styles from './PageCanvas.module.css';
import { pageSaver, usePageSaveState, useShownElements } from './pageInk.ts';
import { SaveStatus } from './SaveStatus.tsx';
import { ZoomControls } from './ZoomControls.tsx';

const ZOOM_STEP = 1.25;

interface PageCanvasProps {
  summary: PageSummary;
  /** The page with its content, once loaded. */
  page: Page | undefined;
  pen: Pen;
  tool: Tool;
  eraser: Eraser;
  fingerDraws?: boolean;
  /** The touch debug overlay (Menu → Writing → For developers). */
  debugOverlay?: boolean;
  /** A pen touched the screen (pen-first mode may switch on). */
  onPenUsed?(): void;
  /** The engine of this page once it exists (null when it is gone), e.g. for undo and redo. */
  onEngine?(engine: InkEngine | null): void;
  /** Whether undo and redo are possible now. */
  onHistoryChange?(state: { canUndo: boolean; canRedo: boolean }): void;
  /** How many strokes the lasso has selected. */
  onSelectionChange?(count: number): void;
  /** Extra tools shown before the zoom controls (the pen toolbar). */
  tools?: React.ReactNode;
}

export function PageCanvas({
  summary,
  page,
  pen,
  tool,
  eraser,
  fingerDraws = false,
  debugOverlay = false,
  onPenUsed,
  onEngine,
  onHistoryChange,
  onSelectionChange,
  tools,
}: PageCanvasProps) {
  const surface = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<InkEngine | null>(null);
  const [zoom, setZoom] = useState(1);
  const theme = useAppliedTheme();
  const saveState = usePageSaveState(summary.id);
  const elements = useShownElements(page, saveState);

  // The engine calls back into React when a stroke is finished. It must see the newest
  // values, without being created again on every change: keep them in a ref.
  const latest = useRef({
    elements,
    onEngine,
    onHistoryChange,
    onSelectionChange,
    onPenUsed,
    topZ: null as string | null,
  });
  latest.current.elements = elements;
  latest.current.onEngine = onEngine;
  latest.current.onHistoryChange = onHistoryChange;
  latest.current.onSelectionChange = onSelectionChange;
  latest.current.onPenUsed = onPenUsed;

  const pageId = summary.id;
  useEffect(() => {
    const created = new InkEngine(surface.current!, {
      newStroke: (draft) => {
        const stroke: Stroke = { ...draft, type: 'stroke', id: newId(), z: nextZ(latest.current) };
        latest.current.topZ = stroke.z;
        return stroke;
      },
      onChanges: (changes) => {
        for (const change of changes) pageSaver.add(pageId, change);
      },
      onHistoryChange: (state) => latest.current.onHistoryChange?.(state),
      onSelectionChange: (count) => latest.current.onSelectionChange?.(count),
      onZoomChange: setZoom,
      onPenUsed: () => latest.current.onPenUsed?.(),
    });
    setEngine(created);
    latest.current.onEngine?.(created);
    return () => {
      latest.current.onEngine?.(null);
      latest.current.onHistoryChange?.({ canUndo: false, canRedo: false });
      latest.current.onSelectionChange?.(0);
      created.destroy();
      // Leaving the page: send its last strokes now instead of after the pause.
      pageSaver.flush(pageId);
    };
  }, [pageId]);

  // The size as text, so a reloaded tree (new objects, same size) does not reset the view.
  const sizeKey = JSON.stringify(summary.size);
  const size = useMemo(() => JSON.parse(sizeKey) as PageSummary['size'], [sizeKey]);
  useEffect(() => engine?.setPage(size, summary.template), [engine, size, summary.template]);
  useEffect(() => engine?.setElements(elements), [engine, elements]);
  useEffect(() => engine?.setPen(pen), [engine, pen]);
  useEffect(() => engine?.setTool(tool), [engine, tool]);
  useEffect(() => engine?.setEraser(eraser), [engine, eraser]);
  useEffect(() => engine?.setFingerDraws(fingerDraws), [engine, fingerDraws]);
  useEffect(() => engine?.setDebugOverlay(debugOverlay), [engine, debugOverlay]);
  // The paper's own colour, with ink and lines for light or dark paper.
  const paperColour = summary.paperColour;
  useEffect(
    () => engine?.setAppearance(readAppearance(paperColour, paperTone(paperColour, theme))),
    [engine, theme, paperColour],
  );

  const zoomIn = useCallback(() => engine?.zoomBy(ZOOM_STEP), [engine]);
  const zoomOut = useCallback(() => engine?.zoomBy(1 / ZOOM_STEP), [engine]);
  const resetView = useCallback(() => engine?.resetView(), [engine]);
  useShortcut(SHORTCUTS.zoomIn, zoomIn);
  useShortcut(SHORTCUTS.zoomInPlus, zoomIn);
  useShortcut(SHORTCUTS.zoomOut, zoomOut);
  useShortcut(SHORTCUTS.resetZoom, resetView);

  return (
    <div className={styles.area}>
      <div className={styles.toolbar} role="toolbar" aria-label="Pen and view">
        {tools}
        <span className={styles.spacer} />
        <SaveStatus state={saveState} />
        <ZoomControls
          zoom={zoom}
          infinite={size.kind === 'infinite'}
          onZoomIn={zoomIn}
          onZoomOut={zoomOut}
          onReset={resetView}
        />
      </div>
      <div
        ref={surface}
        className={styles.surface}
        data-testid="page-surface"
        aria-label="Page: write or draw here"
        role="application"
      />
    </div>
  );
}

/** A sort key above every element on the page, so a new stroke lies on top. */
function nextZ({ elements, topZ }: { elements: readonly Element[]; topZ: string | null }): string {
  let top = topZ;
  for (const element of elements) {
    if (top === null || compareSortKeys(element.z, top) > 0) top = element.z;
  }
  return sortKeyBetween(top, null);
}
