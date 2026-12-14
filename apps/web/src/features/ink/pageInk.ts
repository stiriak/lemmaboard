/**
 * The ink of one page as the screen should show it: the content saved on the server, with the
 * changes still on their way applied on top. Also the app's one page saver, and loading a page
 * (from the copy on this device first, see `loadPage`).
 */
import { applyPageChanges, type Element, type Page, type PageChange } from '@lemmaboard/schema';
import { useMemo } from 'react';
import { useStore } from 'zustand';
import { api } from '../../api/client.ts';
import { queryClient } from '../../api/queryClient.ts';
import { applyToCachedPage, cachedPage, storePage } from '../../local/page-cache.ts';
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
    const page = queryClient.setQueryData<Page>(pageKey(pageId), (page) =>
      page ? { ...page, content: applyPageChanges(page.content, changes), revision } : page,
    );
    // The copy on this device, too (it no longer gets these changes from the outbox).
    void (page ? storePage(page) : applyToCachedPage(pageId, changes, revision));
  },
  // Notebook, section and page changes go first: a page must exist before ink is saved on it.
  mayStart: () => queryClient.isMutating({ mutationKey: TREE_KEY }) === 0,
});

/**
 * Loads a page for showing. If this device has a copy, that is shown at once (also offline),
 * and the server's copy replaces it when it arrives; otherwise it waits for the server. Every
 * page loaded is stored on the device.
 */
export async function loadPage(pageId: string): Promise<Page> {
  const fetchPage = async () => {
    const page = await api<Page>(`/api/v1/pages/${pageId}`);
    void storePage(page);
    return page;
  };
  const stored = await cachedPage(pageId);
  if (!stored) return fetchPage();
  fetchPage().then(
    (fresh) =>
      // Unless the copy shown is as new (redrawing every stroke for nothing) or newer.
      queryClient.setQueryData<Page>(pageKey(pageId), (shown) =>
        shown && shown.revision >= fresh.revision ? shown : fresh,
      ),
    () => undefined, // offline: the copy on the device is what there is
  );
  // Memory may hold a newer copy than the device (stored a moment after saving).
  const shown = queryClient.getQueryData<Page>(pageKey(pageId));
  return shown && shown.revision >= stored.revision ? shown : stored;
}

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
