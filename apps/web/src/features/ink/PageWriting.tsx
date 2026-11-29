/**
 * Writing on a page: the toolbar (tools, their options, undo/redo) and the drawing area together.
 * The ink engine keeps the page's undo history and the lasso's selection; the buttons and
 * shortcuts only ask it.
 *
 * The pen chosen in the toolbar stays for every page on this device (owner's request after
 * testing 3a); until one is chosen, the default pen from Settings → Pen is used.
 */
import {
  DEFAULT_PEN,
  DEFAULT_TOOL_PENS,
  paperTone,
  type DrawingTool,
  type Page,
  type PageSummary,
} from '@lemmaboard/schema';
import type { InkEngine } from '@lemmaboard/ink-engine';
import { useCallback, useState, type ReactNode } from 'react';
import { SHORTCUTS, useShortcut } from '../../shared/shortcuts.ts';
import { useAppliedTheme } from '../../theme/theme.ts';
import { useUserSettings } from '../layout/useSharedLayout.ts';
import { useInkDeviceStore } from './inkDeviceStore.ts';
import { copyStrokesToSystem, useInkClipboard } from './inkClipboard.ts';
import { PageCanvas } from './PageCanvas.tsx';
import { PenToolbar } from './PenToolbar.tsx';
import { ScribbleTip } from './ScribbleTip.tsx';
import { useLassoKeys } from './useLassoKeys.ts';

interface PageWritingProps {
  summary: PageSummary;
  page: Page | undefined;
  /** More buttons for the toolbar, before and after the pen's (e.g. panels, paper). */
  toolsBefore?: ReactNode;
  toolsAfter?: ReactNode;
}

export function PageWriting({ summary, page, toolsBefore, toolsAfter }: PageWritingProps) {
  const defaultPen = useUserSettings().data?.pen ?? DEFAULT_PEN;
  const chosenPen = useInkDeviceStore((state) => state.pen);
  const pencil = useInkDeviceStore((state) => state.pencil) ?? DEFAULT_TOOL_PENS.pencil;
  const highlighter =
    useInkDeviceStore((state) => state.highlighter) ?? DEFAULT_TOOL_PENS.highlighter;
  const changeDevice = useInkDeviceStore((state) => state.change);
  const fingerDraws = useInkDeviceStore((state) => state.fingerDraws);
  const tool = useInkDeviceStore((state) => state.tool);
  // Each drawing tool has its own colour and width; other tools keep the pen's.
  const drawing: DrawingTool = tool === 'pencil' || tool === 'highlighter' ? tool : 'pen';
  const pen = { pen: chosenPen ?? defaultPen, pencil, highlighter }[drawing];
  const eraser = useInkDeviceStore((state) => state.eraser);
  const [engine, setEngine] = useState<InkEngine | null>(null);
  const [history, setHistory] = useState({ canUndo: false, canRedo: false });
  const undo = useCallback(() => engine?.undo(), [engine]);
  const redo = useCallback(() => engine?.redo(), [engine]);
  const tone = paperTone(summary.paperColour, useAppliedTheme());
  const [selected, setSelected] = useState(0);
  const canPaste = useInkClipboard((state) => state.elements.length > 0);
  // Pasted strokes are selected, so they can be moved at once: that needs the lasso.
  const pasted = useCallback(() => changeDevice({ tool: 'lasso' }), [changeDevice]);
  useLassoKeys(engine, pasted);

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
              onEraserChange={(changed) => changeDevice({ eraser: changed })}
              pen={pen}
              defaultWidth={defaultPen.width}
              onPenChange={(changed) => changeDevice({ [drawing]: changed })}
              tone={tone}
              undo={{
                onUndo: undo,
                onRedo: redo,
                canUndo: history.canUndo,
                canRedo: history.canRedo,
              }}
              lasso={{
                selected,
                canPaste,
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
