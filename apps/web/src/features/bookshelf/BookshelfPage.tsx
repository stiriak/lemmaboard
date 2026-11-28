/**
 * The home screen: favourite and recent pages on the left (one box above the other), every
 * notebook as a cover on the right (drag to reorder) with an "Archived" shelf below. On narrow
 * screens the two parts are one column, the pages first.
 */
import { DndContext } from '@dnd-kit/core';
import { rectSortingStrategy, SortableContext } from '@dnd-kit/sortable';
import { PALETTE_COLOURS } from '@lemmaboard/schema';
import { BookPlus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../shared/Button.tsx';
import { announcements, useDragSensors } from '../../shared/dnd.ts';
import { DragPreview, useDragPreview } from '../../shared/DragPreview.tsx';
import { Message } from '../../shared/Message.tsx';
import { NameColourDialog } from '../../shared/NameColourDialog.tsx';
import screen from '../../shared/Screen.module.css';
import { useNewNotebook } from '../notebooks/useNewNotebook.ts';
import { useReorderNotebooks } from '../notebooks/useReorderNotebooks.ts';
import { activeNotebooks, archivedNotebooks, useTree } from '../tree/useTree.ts';
import styles from './BookshelfPage.module.css';
import { NotebookCover } from './NotebookCover.tsx';
import { PageShortcuts } from './PageShortcuts.tsx';

export function BookshelfPage() {
  const { data: tree, error } = useTree();
  const [creating, setCreating] = useState(false);
  const newNotebook = useNewNotebook();
  const sensors = useDragSensors();
  const active = tree ? activeNotebooks(tree) : [];
  const reorder = useReorderNotebooks(active);
  const preview = useDragPreview();
  const nameOf = (id: string) => active.find((n) => n.id === id)?.name ?? 'notebook';

  if (error) {
    return (
      <div className={screen.screen}>
        <Message kind="error">{error.message}</Message>
      </div>
    );
  }
  if (!tree) return <p className={screen.screen}>Loading…</p>;

  const archived = archivedNotebooks(tree);
  // Each new notebook gets the next palette colour, so neighbours look different.
  const nextColour = PALETTE_COLOURS[tree.notebooks.length % PALETTE_COLOURS.length]!;

  return (
    <div className={`${screen.screen} ${styles.home}`}>
      <aside className={styles.pages} aria-label="Favourite and recent pages">
        <PageShortcuts tree={tree} />
      </aside>
      <div className={styles.notebooks}>
        <div className={styles.header}>
          <h1>Notebooks</h1>
          <Button variant="primary" onClick={() => setCreating(true)}>
            <BookPlus size={18} aria-hidden />
            New notebook
          </Button>
        </div>

        {active.length === 0 ? (
          <p className={styles.empty}>No notebooks yet. Start with “New notebook”.</p>
        ) : (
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
            <SortableContext items={active.map((n) => n.id)} strategy={rectSortingStrategy}>
              <ul className={styles.shelf} aria-label="Notebooks">
                {active.map((notebook) => (
                  <NotebookCover key={notebook.id} notebook={notebook} sortable />
                ))}
              </ul>
            </SortableContext>
            <DragPreview label={preview.active ? nameOf(preview.active) : null} />
          </DndContext>
        )}

        {archived.length > 0 && (
          <details className={styles.archive}>
            <summary>Archived ({archived.length})</summary>
            <ul className={styles.shelf} aria-label="Archived notebooks">
              {archived.map((notebook) => (
                <NotebookCover key={notebook.id} notebook={notebook} sortable={false} />
              ))}
            </ul>
          </details>
        )}
      </div>

      <NameColourDialog
        open={creating}
        onOpenChange={setCreating}
        title="New notebook"
        nameLabel="Name"
        submitLabel="Create"
        initialName=""
        initialColour={nextColour}
        onSubmit={(name, colour) => void newNotebook(name, colour)}
      />
    </div>
  );
}
