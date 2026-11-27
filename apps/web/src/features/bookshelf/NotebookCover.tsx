import highlight from '../../shared/Highlight.module.css';
import { useJustMoved } from '../../shared/justMoved.ts';
import { makeRailLabel, type Notebook } from '@lemmaboard/schema';
import { Pin } from 'lucide-react';
import { Link } from 'react-router';
import { useSortableItem } from '../../shared/dnd.ts';
import { InlineEdit } from '../../shared/InlineEdit.tsx';
import { ActionMenu, ContextActions } from '../../shared/Menu.tsx';
import { paletteStyle } from '../../shared/palette.ts';
import { useNotebookMenu } from '../notebooks/useNotebookMenu.tsx';
import styles from './BookshelfPage.module.css';

/**
 * One notebook on the bookshelf: a coloured cover with its short label and name.
 * Drag the cover to reorder (`sortable`: only on the main shelf, not the archive).
 */
export function NotebookCover({ notebook, sortable }: { notebook: Notebook; sortable: boolean }) {
  const menu = useNotebookMenu(notebook);
  const drag = useSortableItem(notebook.id, notebook.name);
  const moved = useJustMoved(notebook.id);
  return (
    <li
      className={`${styles.item} ${moved.justMoved ? highlight.justMoved : ''}`}
      data-just-moved={moved.justMoved || undefined}
      ref={(node) => {
        if (sortable) drag.nodeRef(node);
        moved.setElement(node);
      }}
      style={sortable ? drag.style : undefined}
    >
      <ContextActions actions={menu.actions}>
        <Link
          {...(sortable ? drag.handleProps : {})}
          to={`/notebook/${notebook.id}`}
          className={styles.cover}
          style={paletteStyle(notebook.colour)}
          aria-label={notebook.name}
        >
          <span className={styles.label} aria-hidden>
            {notebook.railLabel ?? makeRailLabel(notebook.name)}
          </span>
          {notebook.pinned && <Pin className={styles.pin} size={16} aria-label="Pinned" />}
        </Link>
      </ContextActions>
      <div className={styles.caption}>
        {menu.renaming ? (
          <InlineEdit value={notebook.name} label="Notebook name" onDone={menu.finishRename} />
        ) : (
          <Link to={`/notebook/${notebook.id}`} className={styles.name} tabIndex={-1}>
            {notebook.name}
          </Link>
        )}
        <ActionMenu label={`Actions for ${notebook.name}`} actions={menu.actions} />
      </div>
      {menu.dialogs}
    </li>
  );
}
