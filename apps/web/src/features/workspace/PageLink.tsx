/** One page in the sidebar: opens it, and has a menu to rename (in place) or delete it. */
import type { PageSummary } from '@lemmaboard/schema';
import { Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { InlineEdit } from '../../shared/InlineEdit.tsx';
import { ActionMenu, ContextActions, type MenuAction } from '../../shared/Menu.tsx';
import { useDeletePage, useUpdatePage } from '../tree/actions.ts';
import { pageTitle } from '../tree/useTree.ts';
import styles from './SectionTree.module.css';

interface PageLinkProps {
  page: PageSummary;
  current: boolean;
  /** The pages of the same section, to pick the next page to show after deleting this one. */
  siblings: PageSummary[];
}

export function PageLink({ page, current, siblings }: PageLinkProps) {
  const [renaming, setRenaming] = useState(false);
  const remove = useDeletePage();
  const update = useUpdatePage();
  const navigate = useNavigate();
  const title = pageTitle(page);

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
    { label: 'Delete', icon: Trash2, danger: true, onSelect: deletePage },
  ];

  return (
    <li className={styles.pageRow}>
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
            to={`/page/${page.id}`}
            className={`${styles.page} ${page.title ? '' : styles.untitled}`}
            aria-current={current ? 'page' : undefined}
          >
            {title}
          </Link>
        </ContextActions>
      )}
      <ActionMenu label={`Actions for page ${title}`} actions={actions} />
    </li>
  );
}
