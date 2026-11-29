/**
 * Writing on a page: the toolbar (tools, their options, undo/redo) and the drawing area together.
 * The ink engine keeps the page's undo history and the lasso's selection; the buttons and
 * shortcuts only ask it.
 *
 * The tools' colours, widths and eraser are saved with the user (toolSettings.ts), the same
 * on every page and device; which tool is in use stays per device.
 */
import {
  STANDARD_TOOLS,
  paperTone,
  type DrawingTool,
  type Page,
  type PageSummary,
} from '@lemmaboard/schema';
import type { InkEngine } from '@lemmaboard/ink-engine';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { SHORTCUTS, useShortcut } from '../../shared/shortcuts.ts';
import { useAppliedTheme } from '../../theme/theme.ts';
import { useInkDeviceStore } from './inkDeviceStore.ts';
import { penUsed, usePalmRejection } from './usePalmRejection.ts';
import { copyStrokesToSystem, useInkClipboard } from './inkClipboard.ts';
import { PageCanvas } from './PageCanvas.tsx';
import { PenToolbar } from './PenToolbar.tsx';
import { ScribbleTip } from './ScribbleTip.tsx';
import { changeSlots, saveTools, useTools } from './toolSettings.ts';
import { useLassoKeys } from './useLassoKeys.ts';

interface PageWritingProps {
  summary: PageSummary;
  page: Page | undefined;
  /** More buttons for the toolbar, before and after the pen's (e.g. panels, paper). */
  toolsBefore?: ReactNode;
  toolsAfter?: ReactNode;
}

export function PageWriting({ summary, page, toolsBefore, toolsAfter }: PageWritingProps) {
  const loadedTools = useTools();
  const tools = loadedTools ?? STANDARD_TOOLS;
  const changeDevice = useInkDeviceStore((state) => state.change);
  const fingerDraws = useInkDeviceStore((state) => state.fingerDraws);
  const debugOverlay = useInkDeviceStore((state) => state.debugOverlay);
  const tool = useInkDeviceStore((state) => state.tool);
  // Each drawing tool has its own colour and width; other tools keep the pen's.
  const drawing: DrawingTool = tool === 'pencil' || tool === 'highlighter' ? tool : 'pen';
  const slots = tools[drawing];
  // A new object only when colour or width change (the engine is told about every new pen).
  const pen = useMemo(
    () => ({ colour: slots.colour, width: slots.width }),
    [slots.colour, slots.width],
  );
  const eraser = tools.eraser;
  const appTone = useAppliedTheme();
  const [engine, setEngine] = useState<InkEngine | null>(null);
  const [history, setHistory] = useState({ canUndo: false, canRedo: false });
  const undo = useCallback(() => engine?.undo(), [engine]);
  const redo = useCallback(() => engine?.redo(), [engine]);
  const tone = paperTone(summary.paperColour, appTone);
  const [selected, setSelected] = useState(0);
  const canPaste = useInkClipboard((state) => state.elements.length > 0);
  // Pasted strokes are selected, so they can be moved at once: that needs the lasso.
  const pasted = useCallback(() => changeDevice({ tool: 'lasso' }), [changeDevice]);
  useLassoKeys(engine, pasted);
  usePalmRejection(engine);

  useShortcut(SHORTCUTS.undo, undo);
  useShortcut(SHORTCUTS.redo, redo);
  useShortcut(SHORTCUTS.redoAlt, redo);

  return (
    <>
      <ScribbleTip />
      <PageCanvas
        summary={summary}
        page={page}
        pen={pen}
        tool={tool}
        eraser={eraser}
        fingerDraws={fingerDraws}
        debugOverlay={debugOverlay}
        onPenUsed={penUsed}
        onEngine={setEngine}
        onHistoryChange={setHistory}
        onSelectionChange={setSelected}
        tools={
          <>
            {toolsBefore}
            <PenToolbar
              tool={tool}
              onToolChange={(changed) => changeDevice({ tool: changed })}
              eraser={eraser}
              onEraserChange={(changed) => saveTools({ ...tools, eraser: changed })}
              slots={loadedTools && slots}
              onSlotsChange={(changed) => changeSlots(tools, drawing, changed)}
              tone={tone}
              appTone={appTone}
              undo={{
                onUndo: undo,
                onRedo: redo,
                canUndo: history.canUndo,
                canRedo: history.canRedo,
              }}
              lasso={{
                selected,
                canPaste,
                colours: tools.pen.colours,
                onRecolour: (colour) => engine?.recolourSelection(colour),
                onCopy: () => engine && copyStrokesToSystem(engine.selectedElements()),
                onPaste: () => {
                  engine?.paste(useInkClipboard.getState().elements, 'centre');
                  pasted();
                },
                onDuplicate: () => engine?.duplicateSelection(),
                onDelete: () => engine?.deleteSelection(),
              }}
            />
            {toolsAfter}
          </>
        }
      />
    </>
  );
}
