/**
 * Undo and redo for the strokes drawn on this visit to the page (Phase 3a). Undo sends a
 * "remove" change, redo adds the same stroke again (same ID and place), so the saved page
 * always matches the screen. Phase 3b replaces this with undo for every kind of change.
 */
import type { Stroke } from '@lemmaboard/schema';
import { useCallback, useRef, useState } from 'react';
import { pageSaver } from './pageInk.ts';

export function useStrokeHistory(pageId: string) {
  // The lists live in a ref (not state) because undo must send exactly one change per click;
  // `counts` is state so the buttons update.
  const history = useRef<{ done: Stroke[]; undone: Stroke[] }>({ done: [], undone: [] });
  const [counts, setCounts] = useState({ done: 0, undone: 0 });
  const update = useCallback(() => {
    setCounts({ done: history.current.done.length, undone: history.current.undone.length });
  }, []);

  const drawn = useCallback(
    (stroke: Stroke) => {
      history.current.done.push(stroke);
      // A new stroke makes the undone ones unreachable, as in every editor.
      history.current.undone = [];
      update();
    },
    [update],
  );

  const undo = useCallback(() => {
    const stroke = history.current.done.pop();
    if (!stroke) return;
    pageSaver.add(pageId, { op: 'remove', id: stroke.id });
    history.current.undone.push(stroke);
    update();
  }, [pageId, update]);

  const redo = useCallback(() => {
    const stroke = history.current.undone.pop();
    if (!stroke) return;
    pageSaver.add(pageId, { op: 'add', element: stroke });
    history.current.done.push(stroke);
    update();
  }, [pageId, update]);

  return { drawn, undo, redo, canUndo: counts.done > 0, canRedo: counts.undone > 0 };
}
