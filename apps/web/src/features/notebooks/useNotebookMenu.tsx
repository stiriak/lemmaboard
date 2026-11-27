/**
 * The actions for one notebook (rename, colour, paper for new pages, pin, archive, delete),
 * with the dialogs they need. Used on the bookshelf and above the sidebar:
 *
 *   const menu = useNotebookMenu(notebook);
 *   <ActionMenu label="Notebook actions" actions={menu.actions} />
 *   {menu.renaming ? <InlineEdit ... onDone={menu.finishRename} /> : notebook.name}
 *   {menu.dialogs}
 */
import type { Notebook } from '@lemmaboard/schema';
import { Archive, ArchiveRestore, FileCog, Pencil, Pin, PinOff, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ConfirmDialog } from '../../shared/ConfirmDialog.tsx';
import type { MenuEntry } from '../../shared/Menu.tsx';
import { useDeleteNotebook, useUpdateNotebook, useUpdateNotebookPrefs } from '../tree/actions.ts';
import { NotebookPaperDialog } from './NotebookPaperDialog.tsx';

type OpenDialog = 'paper' | 'delete' | null;

export function useNotebookMenu(notebook: Notebook) {
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [renaming, setRenaming] = useState(false);
  const update = useUpdateNotebook();
  const updatePrefs = useUpdateNotebookPrefs();
  const remove = useDeleteNotebook();
  const navigate = useNavigate();
  const archived = notebook.archivedAt !== null;
  const close = (open: boolean) => !open && setDialog(null);

  const actions: MenuEntry[] = [
    { label: 'Rename', icon: Pencil, onSelect: () => setRenaming(true) },
    {
      colour: notebook.colour,
      onColour: (colour) => update.mutate({ id: notebook.id, changes: { colour } }),
    },
    { label: 'Paper for new pages…', icon: FileCog, onSelect: () => setDialog('paper') },
    notebook.pinned
      ? {
          label: 'Unpin',
          icon: PinOff,
          onSelect: () => updatePrefs.mutate({ id: notebook.id, changes: { pinned: false } }),
        }
      : {
          label: 'Pin',
          icon: Pin,
          onSelect: () => updatePrefs.mutate({ id: notebook.id, changes: { pinned: true } }),
        },
    archived
      ? {
          label: 'Bring back from archive',
          icon: ArchiveRestore,
          onSelect: () => update.mutate({ id: notebook.id, changes: { archived: false } }),
        }
      : {
          label: 'Archive',
          icon: Archive,
          onSelect: () => update.mutate({ id: notebook.id, changes: { archived: true } }),
        },
    { label: 'Delete…', icon: Trash2, danger: true, onSelect: () => setDialog('delete') },
  ];

  const dialogs = (
    <>
      <NotebookPaperDialog open={dialog === 'paper'} onOpenChange={close} notebook={notebook} />
      <ConfirmDialog
        open={dialog === 'delete'}
        onOpenChange={close}
        title={`Delete “${notebook.name}”?`}
        description="The notebook and everything in it go to Recently deleted (in the menu), where you can bring them back."
        confirmLabel="Delete notebook"
        onConfirm={() => {
          remove.mutate(notebook.id);
          void navigate('/');
        }}
      />
    </>
  );

  /** For <InlineEdit onDone>: saves the new name (null = cancelled) and ends renaming. */
  function finishRename(name: string | null) {
    setRenaming(false);
    if (name) update.mutate({ id: notebook.id, changes: { name } });
  }

  return { actions, dialogs, renaming, finishRename };
}
