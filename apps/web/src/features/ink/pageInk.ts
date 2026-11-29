/**
 * The ink of one page as the screen should show it: the content saved on the server, with the
 * changes still on their way applied on top. Also the app's one page saver.
 */
import { applyPageChanges, type Element, type Page, type PageChange } from '@lemmaboard/schema';
import { useMemo } from 'react';
import { useStore } from 'zustand';
import { api } from '../../api/client.ts';
import { queryClient } from '../../api/queryClient.ts';
import { TREE_KEY } from '../tree/useTree.ts';
import { createPageSaver, shownChanges, type PageSaveState } from './page-saver.ts';

export const pageKey = (pageId: string) => ['page', pageId];

export const pageSaver = createPageSaver({
  send: (pageId, changes) =>
    api<{ revision: number }>(`/api/v1/pages/${pageId}/changes`, {
      method: 'POST',
      body: { changes },
    }),
  saved: (pageId, changes, revision) => {
    queryClient.setQueryData<Page>(pageKey(pageId), (page) =>
      page ? { ...page, content: applyPageChanges(page.content, changes), revision } : page,
    );
  },
  // Notebook, section and page changes go first: a page must exist before ink is saved on it.
  mayStart: () => queryClient.isMutating({ mutationKey: TREE_KEY }) === 0,
});

const NO_CHANGES: readonly PageChange[] = [];

/** The save state of one page ("Saving…", "Saved", ...), updated as it changes. */
export function usePageSaveState(pageId: string): PageSaveState {
  const unsaved = useStore(pageSaver.store, (pages) => pages[pageId]?.unsaved ?? NO_CHANGES);
  const status = useStore(pageSaver.store, (pages) => pages[pageId]?.status ?? 'saved');
  const error = useStore(pageSaver.store, (pages) => pages[pageId]?.error);
  const sent = useStore(pageSaver.store, (pages) => pages[pageId]?.sent);
  return { unsaved, status, error, sent };
}

/**
 * The elements to show. `applyPageChanges` keeps the element objects it is given, so the ink
 * engine sees which strokes are new and only draws those.
 */
export function useShownElements(page: Page | undefined, state: PageSaveState) {
  const { unsaved, sent } = state;
  return useMemo<readonly Element[]>(
    () =>
      page
        ? applyPageChanges(page.content, shownChanges({ unsaved, sent }, page.revision)).elements
        : [],
    [page, unsaved, sent],
  );
}
