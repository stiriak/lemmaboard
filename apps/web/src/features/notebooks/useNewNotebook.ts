/**
 * Creates a notebook with one section and one empty page, then opens that page, so you can
 * start writing at once.
 */
import { newId, sortKeyBetween, type PaletteColour, type Tree } from '@lemmaboard/schema';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { useLayoutStore } from '../layout/layoutStore.ts';
import { useCreateNotebook, useCreatePage, useCreateSection } from '../tree/actions.ts';
import { bySortKey, TREE_KEY } from '../tree/useTree.ts';

export function useNewNotebook() {
  const queryClient = useQueryClient();
  const createNotebook = useCreateNotebook();
  const createSection = useCreateSection();
  const createPage = useCreatePage();
  const navigate = useNavigate();

  return async (name: string, colour: PaletteColour) => {
    const tree = queryClient.getQueryData<Tree>(TREE_KEY);
    const last = bySortKey(tree?.notebooks ?? []).at(-1);
    const notebookId = newId();
    const sectionId = newId();
    const pageId = newId();
    // One after the other: the server needs the notebook before the section, and so on.
    await createNotebook.mutateAsync({
      id: notebookId,
      name,
      colour,
      sortKey: sortKeyBetween(last?.sortKey ?? null, null),
      showOnRail: useLayoutStore.getState().layout.newNotebooksOnRail,
    });
    await createSection.mutateAsync({
      id: sectionId,
      notebookId,
      name: 'Section 1',
      colour,
      sortKey: sortKeyBetween(null, null),
    });
    await createPage.mutateAsync({
      id: pageId,
      sectionId,
      title: '',
      sortKey: sortKeyBetween(null, null),
    });
    void navigate(`/page/${pageId}`);
  };
}
