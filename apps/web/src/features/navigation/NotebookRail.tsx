/**
 * The rail: a slim strip at the outer edge with a tile per notebook (its short label and
 * colour). Right-click or long-press a tile for its menu; drag tiles to reorder them.
 * "All notebooks" at the bottom lists every notebook, also the ones hidden from the rail.
 */
import highlight from '../../shared/Highlight.module.css';
import { useJustMoved } from '../../shared/justMoved.ts';
import { DndContext } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { makeRailLabel, railLabelSchema, type Notebook } from '@lemmaboard/schema';
import { EyeOff, LayoutGrid, Type } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { announcements, useDragSensors, useSortableItem } from '../../shared/dnd.ts';
import { DragPreview, useDragPreview } from '../../shared/DragPreview.tsx';
import { InlineEdit } from '../../shared/InlineEdit.tsx';
import { ContextActions, type MenuEntry } from '../../shared/Menu.tsx';
import { paletteStyle } from '../../shared/palette.ts';
import { useToast } from '../../shared/Toast.tsx';
import { useNotebookMenu } from '../notebooks/useNotebookMenu.tsx';
import { useReorderNotebooks } from '../notebooks/useReorderNotebooks.ts';
import { useUpdateNotebookPrefs } from '../tree/actions.ts';
import { activeNotebooks, useTree } from '../tree/useTree.ts';
import { AllNotebooksDialog } from './AllNotebooksDialog.tsx';
import styles from './NotebookRail.module.css';

interface NotebookRailProps {
  currentNotebookId: string;
  className?: string;
}

export function NotebookRail({ currentNotebookId, className }: NotebookRailProps) {
  const { data: tree } = useTree();
  const [showAll, setShowAll] = useState(false);
  const onRail = tree ? activeNotebooks(tree).filter((notebook) => notebook.showOnRail) : [];
  const sensors = useDragSensors();
  const reorder = useReorderNotebooks(onRail);
  const preview = useDragPreview();
  const nameOf = (id: string) => onRail.find((n) => n.id === id)?.name ?? 'notebook';

  return (
    <nav className={`${styles.rail} ${className ?? ''}`} aria-label="Notebooks on the rail">
      <DndContext
        sensors={sensors}
        onDragStart={preview.onDragStart}
        onDragEnd={(event) => {
          preview.clear();
          reorder(event);
        }}
        onDragCancel={preview.clear}
        accessibility={{ announcements: announcements(nameOf) }}
      >
        <SortableContext items={onRail.map((n) => n.id)} strategy={verticalListSortingStrategy}>
          <ul className={styles.tiles}>
            {onRail.map((notebook) => (
              <RailTile
                key={notebook.id}
                notebook={notebook}
                current={notebook.id === currentNotebookId}
              />
            ))}
          </ul>
        </SortableContext>
        <DragPreview label={preview.active ? nameOf(preview.active) : null} />
      </DndContext>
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
  const drag = useSortableItem(notebook.id, notebook.name);
  const moved = useJustMoved(notebook.id);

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

  // "Rename" needs room for the whole name, so it is offered in the panel, not on the tile.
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
    <li className={styles.item} ref={moved.setElement}>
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
            {...drag.props}
            to={`/notebook/${notebook.id}`}
            className={`${styles.tile} ${moved.justMoved ? highlight.justMoved : ''}`}
            data-just-moved={moved.justMoved || undefined}
            style={{ ...paletteStyle(notebook.colour), ...drag.style }}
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
