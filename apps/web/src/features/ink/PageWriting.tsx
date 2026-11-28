/**
 * Writing on a page: the pen toolbar, undo/redo and the drawing area together.
 *
 * The pen chosen in the toolbar stays for every page on this device (owner's request after
 * testing 3a); until one is chosen, the default pen from Settings → Pen is used.
 */
import { DEFAULT_PEN, paperTone, type Page, type PageSummary } from '@lemmaboard/schema';
import type { ReactNode } from 'react';
import { SHORTCUTS, useShortcut } from '../../shared/shortcuts.ts';
import { useAppliedTheme } from '../../theme/theme.ts';
import { useUserSettings } from '../layout/useSharedLayout.ts';
import { useInkDeviceStore } from './inkDeviceStore.ts';
import { PageCanvas } from './PageCanvas.tsx';
import { PenToolbar } from './PenToolbar.tsx';
import { ScribbleTip } from './ScribbleTip.tsx';
import { useStrokeHistory } from './useStrokeHistory.ts';

interface PageWritingProps {
  summary: PageSummary;
  page: Page | undefined;
  /** More buttons for the toolbar, before and after the pen's (e.g. panels, paper). */
  toolsBefore?: ReactNode;
  toolsAfter?: ReactNode;
}

export function PageWriting({ summary, page, toolsBefore, toolsAfter }: PageWritingProps) {
  const defaultPen = useUserSettings().data?.pen ?? DEFAULT_PEN;
  const chosen = useInkDeviceStore((state) => state.pen);
  const changeDevice = useInkDeviceStore((state) => state.change);
  const pen = chosen ?? defaultPen;
  const fingerDraws = useInkDeviceStore((state) => state.fingerDraws);
  const history = useStrokeHistory(summary.id);
  const tone = paperTone(summary.paperColour, useAppliedTheme());

  useShortcut(SHORTCUTS.undo, history.undo);
  useShortcut(SHORTCUTS.redo, history.redo);
  useShortcut(SHORTCUTS.redoAlt, history.redo);

  return (
    <>
      <ScribbleTip />
      <PageCanvas
        summary={summary}
        page={page}
        pen={pen}
        fingerDraws={fingerDraws}
        onStrokeDrawn={history.drawn}
        tools={
          <>
            {toolsBefore}
            <PenToolbar
              pen={pen}
              defaultWidth={defaultPen.width}
              onPenChange={(changed) => changeDevice({ pen: changed })}
              tone={tone}
              undo={{
                onUndo: history.undo,
                onRedo: history.redo,
                canUndo: history.canUndo,
                canRedo: history.canRedo,
              }}
            />
            {toolsAfter}
          </>
        }
      />
    </>
  );
}
