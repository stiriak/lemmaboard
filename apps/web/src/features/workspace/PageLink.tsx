/**
 * One page in the panel: opens it; drag it to reorder or move it; its menu can rename (in
 * place), mark as favourite, move to another section or notebook, or delete.
 */
import highlight from '../../shared/Highlight.module.css';
import { useJustMoved } from '../../shared/justMoved.ts';
import type { PageSummary } from '@lemmaboard/schema';
import { FolderInput, Pencil, Star, StarOff, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useSortableItem } from '../../shared/dnd.ts';
import { InlineEdit } from '../../shared/InlineEdit.tsx';
import { ActionMenu, ContextActions, type MenuAction } from '../../shared/Menu.tsx';
import { useDeletePage, useUpdatePage } from '../tree/actions.ts';
import { pageTitle } from '../tree/useTree.ts';
import { MovePageDialog } from './MovePageDialog.tsx';
import styles from './SectionTree.module.css';
import { pageDragId } from './useTreeDrag.ts';

interface PageLinkProps {
  page: PageSummary;
  current: boolean;
  /** The pages of the same section, to pick the next page to show after deleting this one. */
  siblings: PageSummary[];
}

export function PageLink({ page, current, siblings }: PageLinkProps) {
  const [renaming, setRenaming] = useState(false);
  const [moving, setMoving] = useState(false);
  const remove = useDeletePage();
  const update = useUpdatePage();
  const navigate = useNavigate();
  const title = pageTitle(page);
  const drag = useSortableItem(pageDragId(page.id), `page ${title}`);
  const moved = useJustMoved(page.id);

  function deletePage() {
    // Pages go to the trash without asking: one click in Recently deleted brings them back.
    remove.mutate(page.id);
    if (!current) return;
    const index = siblings.findIndex((p) => p.id === page.id);
    const next = siblings[index + 1] ?? siblings[index - 1];
    void navigate(next ? `/page/${next.id}` : '/', { replace: true });
  }

  const actions: MenuAction[] = [
    { label: 'Rename', icon: Pencil, onSelect: () => setRenaming(true) },
    page.favourite
      ? {
          label: 'Remove from favourites',
          icon: StarOff,
          onSelect: () => update.mutate({ id: page.id, changes: { favourite: false } }),
        }
      : {
          label: 'Add to favourites',
          icon: Star,
          onSelect: () => update.mutate({ id: page.id, changes: { favourite: true } }),
        },
    { label: 'Move to…', icon: FolderInput, onSelect: () => setMoving(true) },
    { label: 'Delete', icon: Trash2, danger: true, onSelect: deletePage },
  ];

  return (
    <li
      className={`${styles.pageRow} ${moved.justMoved ? highlight.justMoved : ''}`}
      data-just-moved={moved.justMoved || undefined}
      ref={(node) => {
        drag.nodeRef(node);
        moved.setElement(node);
      }}
      style={drag.style}
    >
      {renaming ? (
        <InlineEdit
          value={page.title}
          label="Page title"
          allowEmpty
          maxLength={300}
          className={styles.pageEdit}
          onDone={(newTitle) => {
            setRenaming(false);
            if (newTitle !== null) update.mutate({ id: page.id, changes: { title: newTitle } });
          }}
        />
      ) : (
        <ContextActions actions={actions}>
          <Link
            {...drag.handleProps}
            to={`/page/${page.id}`}
            className={`${styles.page} ${page.title ? '' : styles.untitled}`}
            aria-current={current ? 'page' : undefined}
          >
            {title}
            {page.favourite && <Star className={styles.star} size={14} aria-label="Favourite" />}
          </Link>
        </ContextActions>
      )}
      <ActionMenu label={`Actions for page ${title}`} actions={actions} />
      <MovePageDialog open={moving} onOpenChange={setMoving} page={page} />
    </li>
  );
}
