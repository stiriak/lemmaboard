/**
 * The actions for one section (new page, rename, colour, delete) with the delete dialog.
 * Used by the tree and by the tabs layout.
 */
import { newId, sortKeyBetween, type Section } from '@lemmaboard/schema';
import { FilePlus, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ConfirmDialog } from '../../shared/ConfirmDialog.tsx';
import type { MenuEntry } from '../../shared/Menu.tsx';
import { useCreatePage, useDeleteSection, useUpdateSection } from '../tree/actions.ts';
import { pagesOf, useTree } from '../tree/useTree.ts';

interface Options {
  currentPageId: string | null;
  /** A section just created starts with its name being edited. */
  isNew?: boolean;
  /** Called after "New page" (e.g. to fold the section open). */
  onNewPage?(): void;
}

export function useSectionMenu(
  section: Section,
  { currentPageId, isNew = false, onNewPage }: Options,
) {
  const { data: tree } = useTree();
  const pages = tree ? pagesOf(tree, section.id) : [];
  const [deleting, setDeleting] = useState(false);
  // useState only uses this the first time: a new section starts with its name being edited.
  const [renaming, setRenaming] = useState(isNew);
  const update = useUpdateSection();
  const remove = useDeleteSection();
  const createPage = useCreatePage();
  const navigate = useNavigate();

  function newPage() {
    const id = newId();
    createPage.mutate({
      id,
      sectionId: section.id,
      title: '',
      sortKey: sortKeyBetween(pages.at(-1)?.sortKey ?? null, null),
    });
    onNewPage?.();
    // The page view puts the cursor in the title, so you can name the page right away.
    void navigate(`/page/${id}`, { state: { focusTitle: true } });
  }

  /** For <InlineEdit onDone>: saves the new name (null = cancelled) and ends renaming. */
  function finishRename(name: string | null) {
    setRenaming(false);
    if (name) update.mutate({ id: section.id, changes: { name } });
  }

  const actions: MenuEntry[] = [
    { label: 'New page', icon: FilePlus, onSelect: newPage },
    { label: 'Rename', icon: Pencil, onSelect: () => setRenaming(true) },
    {
      colour: section.colour,
      onColour: (colour) => update.mutate({ id: section.id, changes: { colour } }),
    },
    { label: 'Delete…', icon: Trash2, danger: true, onSelect: () => setDeleting(true) },
  ];

  const containsCurrent = pages.some((page) => page.id === currentPageId);
  const dialogs = (
    <ConfirmDialog
      open={deleting}
      onOpenChange={setDeleting}
      title={`Delete section “${section.name}”?`}
      description={`The section and its ${pages.length === 1 ? 'page go' : `${pages.length} pages go`} to Recently deleted (in the menu), where you can bring them back.`}
      confirmLabel="Delete section"
      onConfirm={() => {
        remove.mutate(section.id);
        if (containsCurrent) void navigate(`/notebook/${section.notebookId}`, { replace: true });
      }}
    />
  );

  return { actions, dialogs, pages, renaming, finishRename, newPage };
}
