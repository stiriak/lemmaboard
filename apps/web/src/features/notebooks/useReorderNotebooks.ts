/**
 * Reordering notebooks by drag and drop (rail and bookshelf share the same order).
 */
import type { DragEndEvent } from '@dnd-kit/core';
import type { Notebook } from '@lemmaboard/schema';
import { markJustMoved } from '../../shared/justMoved.ts';
import { sortKeyForMove, targetIndexInSameList } from '../tree/moves.ts';
import { useUpdateNotebook } from '../tree/actions.ts';

/** `list`: the notebooks as shown, in order. */
export function useReorderNotebooks(list: Notebook[]) {
  const update = useUpdateNotebook();
  return (event: DragEndEvent) => {
    const movedId = String(event.active.id);
    const overId = event.over ? String(event.over.id) : null;
    if (!overId || overId === movedId) return;
    const index = targetIndexInSameList(list, movedId, overId);
    update.mutate({ id: movedId, changes: { sortKey: sortKeyForMove(list, movedId, index) } });
    markJustMoved(movedId);
  };
}
