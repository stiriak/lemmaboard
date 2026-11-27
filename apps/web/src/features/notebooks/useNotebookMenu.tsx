/**
 * The actions for one notebook (rename and colour, paper for new pages, pin, archive, delete),
 * with the dialogs they need. Used on the bookshelf and above the sidebar:
 *
 *   const menu = useNotebookMenu(notebook);
 *   <ActionMenu label="Notebook actions" actions={menu.actions} />
 *   {menu.dialogs}
 */
import type { Notebook } from '@lemmaboard/schema';
import { Archive, ArchiveRestore, FileCog, Palette, Pin, PinOff, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ConfirmDialog } from '../../shared/ConfirmDialog.tsx';
import type { MenuAction } from '../../shared/Menu.tsx';
import { NameColourDialog } from '../../shared/NameColourDialog.tsx';
import { useDeleteNotebook, useUpdateNotebook, useUpdateNotebookPrefs } from '../tree/actions.ts';
import { NotebookPaperDialog } from './NotebookPaperDialog.tsx';

type OpenDialog = 'edit' | 'paper' | 'delete' | null;

export function useNotebookMenu(notebook: Notebook) {
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const update = useUpdateNotebook();
  const updatePrefs = useUpdateNotebookPrefs();
  const remove = useDeleteNotebook();
  const navigate = useNavigate();
  const archived = notebook.archivedAt !== null;
  const close = (open: boolean) => !open && setDialog(null);

  const actions: MenuAction[] = [
    { label: 'Rename and colour…', icon: Palette, onSelect: () => setDialog('edit') },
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
      <NameColourDialog
        open={dialog === 'edit'}
        onOpenChange={close}
        title="Rename notebook"
        nameLabel="Name"
        submitLabel="Save"
        initialName={notebook.name}
        initialColour={notebook.colour}
        onSubmit={(name, colour) => update.mutate({ id: notebook.id, changes: { name, colour } })}
      />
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

  return { actions, dialogs };
}
