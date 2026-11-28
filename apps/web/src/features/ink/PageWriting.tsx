/**
 * Writing on a page: the pen toolbar, undo/redo and the drawing area together.
 *
 * Each page opens with the default pen from Settings → Pen (owner's decision, Phase 3a plan);
 * a choice in the toolbar lasts until you leave the page.
 */
import type { Pen } from '@lemmaboard/ink-engine';
import { DEFAULT_PEN, type Page, type PageSummary } from '@lemmaboard/schema';
import { useState } from 'react';
import { SHORTCUTS, useShortcut } from '../../shared/shortcuts.ts';
import { useUserSettings } from '../layout/useSharedLayout.ts';
import { useInkDeviceStore } from './inkDeviceStore.ts';
import { PageCanvas } from './PageCanvas.tsx';
import { PenToolbar } from './PenToolbar.tsx';
import { ScribbleTip } from './ScribbleTip.tsx';
import { useStrokeHistory } from './useStrokeHistory.ts';

export function PageWriting({ summary, page }: { summary: PageSummary; page: Page | undefined }) {
  const defaultPen = useUserSettings().data?.pen ?? DEFAULT_PEN;
  // null = not changed on this visit: follow the default (which may still be loading).
  const [chosen, setChosen] = useState<Pen | null>(null);
  const pen = chosen ?? defaultPen;
  const fingerDraws = useInkDeviceStore((state) => state.fingerDraws);
  const history = useStrokeHistory(summary.id);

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
          <PenToolbar
            pen={pen}
            defaultWidth={defaultPen.width}
            onPenChange={setChosen}
            undo={{
              onUndo: history.undo,
              onRedo: history.redo,
              canUndo: history.canUndo,
              canRedo: history.canRedo,
            }}
          />
        }
      />
    </>
  );
}
