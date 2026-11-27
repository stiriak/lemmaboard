/**
 * The rail: a slim strip at the outer edge with a tile per notebook (its short label and
 * colour). Right-click or long-press a tile for its menu. "All notebooks" at the bottom lists
 * every notebook, also the ones hidden from the rail.
 */
import { makeRailLabel, railLabelSchema, type Notebook } from '@lemmaboard/schema';
import { EyeOff, LayoutGrid, Type } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { InlineEdit } from '../../shared/InlineEdit.tsx';
import { ContextActions, type MenuEntry } from '../../shared/Menu.tsx';
import { paletteStyle } from '../../shared/palette.ts';
import { useToast } from '../../shared/Toast.tsx';
import { useNotebookMenu } from '../notebooks/useNotebookMenu.tsx';
import { useUpdateNotebookPrefs } from '../tree/actions.ts';
import { activeNotebooks, useTree } from '../tree/useTree.ts';
import { AllNotebooksDialog } from './AllNotebooksDialog.tsx';
import styles from './NotebookRail.module.css';

export function NotebookRail({
  currentNotebookId,
  className,
}: {
  currentNotebookId: string;
  className?: string;
}) {
  const { data: tree } = useTree();
  const [showAll, setShowAll] = useState(false);
  const onRail = tree ? activeNotebooks(tree).filter((notebook) => notebook.showOnRail) : [];

  return (
    <nav className={`${styles.rail} ${className ?? ''}`} aria-label="Notebooks on the rail">
      <ul className={styles.tiles}>
        {onRail.map((notebook) => (
          <RailTile
            key={notebook.id}
            notebook={notebook}
            current={notebook.id === currentNotebookId}
          />
        ))}
      </ul>
      <button
        className={styles.all}
        onClick={() => setShowAll(true)}
        aria-label="All notebooks"
        title="All notebooks"
      >
        <LayoutGrid size={20} aria-hidden />
      </button>
      <AllNotebooksDialog open={showAll} onOpenChange={setShowAll} />
    </nav>
  );
}

/** The label shown on a notebook's tile: the user's own, or one made from the name. */
export function railLabelOf(notebook: Notebook): string {
  return notebook.railLabel ?? makeRailLabel(notebook.name);
}

function RailTile({ notebook, current }: { notebook: Notebook; current: boolean }) {
  const menu = useNotebookMenu(notebook);
  const updatePrefs = useUpdateNotebookPrefs();
  const toast = useToast();
  const [editingLabel, setEditingLabel] = useState(false);

  function finishLabel(label: string | null) {
    setEditingLabel(false);
    if (label === null) return;
    // An empty label goes back to the one made from the name.
    if (label === '') return updatePrefs.mutate({ id: notebook.id, changes: { railLabel: null } });
    if (!railLabelSchema.safeParse(label).success) {
      return toast.show('A rail label can have at most 3 characters.');
    }
    updatePrefs.mutate({ id: notebook.id, changes: { railLabel: label } });
  }

  // "Rename" needs room for the whole name, so it is offered in the sidebar, not on the tile.
  const actions: MenuEntry[] = [
    { label: 'Change rail label', icon: Type, onSelect: () => setEditingLabel(true) },
    {
      label: 'Hide from rail',
      icon: EyeOff,
      onSelect: () => updatePrefs.mutate({ id: notebook.id, changes: { showOnRail: false } }),
    },
    ...menu.actions.filter((action) => !('label' in action) || action.label !== 'Rename'),
  ];

  return (
    <li className={styles.item}>
      {editingLabel ? (
        <InlineEdit
          value={notebook.railLabel ?? ''}
          label={`Rail label for ${notebook.name} (up to 3 characters, empty for automatic)`}
          allowEmpty
          maxLength={12}
          className={styles.labelEdit}
          onDone={finishLabel}
        />
      ) : (
        <ContextActions actions={actions}>
          <Link
            to={`/notebook/${notebook.id}`}
            className={styles.tile}
            style={paletteStyle(notebook.colour)}
            aria-label={notebook.name}
            aria-current={current ? 'true' : undefined}
            title={notebook.name}
          >
            <span aria-hidden>{railLabelOf(notebook)}</span>
          </Link>
        </ContextActions>
      )}
      {menu.dialogs}
    </li>
  );
}
