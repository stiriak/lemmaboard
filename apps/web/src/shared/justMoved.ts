/**
 * Visual feedback for drag and drop: which item was just moved (it lights up briefly in its new
 * place), and whether a section is the target of the page being dragged.
 */
import { useDndContext } from '@dnd-kit/core';
import { useEffect, useRef } from 'react';
import { create } from 'zustand';

/** How long a moved item stays highlighted. */
const HIGHLIGHT_MS = 1600;

interface JustMovedState {
  /** The ID (page, section or notebook) moved last, for a moment; else null. */
  id: string | null;
  mark(id: string): void;
}

let timer: ReturnType<typeof setTimeout> | undefined;

export const useJustMovedStore = create<JustMovedState>((set) => ({
  id: null,
  mark: (id) => {
    clearTimeout(timer);
    set({ id });
    timer = setTimeout(() => set({ id: null }), HIGHLIGHT_MS);
  },
}));

/** Marks an item as just moved (call after a drop or "Move to…"). */
export function markJustMoved(id: string) {
  useJustMovedStore.getState().mark(id);
}

/**
 * Whether this item was just moved. Also scrolls it into view, so a page dropped at the end of a
 * long list can be seen. Pass `setElement` the item's element (e.g. in its `ref`).
 */
export function useJustMoved(id: string) {
  const justMoved = useJustMovedStore((state) => state.id === id);
  const element = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (justMoved) element.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [justMoved]);
  return {
    justMoved,
    setElement: (node: HTMLElement | null) => {
      element.current = node;
    },
  };
}

/**
 * Whether the page being dragged would land in this section: it is over the section's name (or
 * tab), or over one of its pages, and comes from another section. (Moving inside the same section
 * already shows by the other pages making room.)
 */
export function useIsDropTarget(sectionId: string, pageIds: readonly string[]): boolean {
  const { active, over } = useDndContext();
  const activeId = String(active?.id ?? '');
  const overId = String(over?.id ?? '');
  if (!activeId.startsWith('page:') || !overId) return false;
  const fromHere = pageIds.includes(activeId.slice('page:'.length));
  if (fromHere) return false;
  if (overId === `section:${sectionId}`) return true;
  return overId.startsWith('page:') && pageIds.includes(overId.slice('page:'.length));
}
