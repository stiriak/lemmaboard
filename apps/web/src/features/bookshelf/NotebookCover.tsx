import { makeRailLabel, type Notebook } from '@lemmaboard/schema';
import { Pin } from 'lucide-react';
import { Link } from 'react-router';
import { InlineEdit } from '../../shared/InlineEdit.tsx';
import { ActionMenu, ContextActions } from '../../shared/Menu.tsx';
import { paletteStyle } from '../../shared/palette.ts';
import { useNotebookMenu } from '../notebooks/useNotebookMenu.tsx';
import styles from './BookshelfPage.module.css';

/** One notebook on the bookshelf: a coloured cover with its short label and name. */
export function NotebookCover({ notebook }: { notebook: Notebook }) {
  const menu = useNotebookMenu(notebook);
  return (
    <li className={styles.item}>
      <ContextActions actions={menu.actions}>
        <Link
          to={`/notebook/${notebook.id}`}
          className={styles.cover}
          style={paletteStyle(notebook.colour)}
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
          <Link to={`/notebook/${notebook.id}`} className={styles.name}>
            {notebook.name}
          </Link>
        )}
        <ActionMenu label={`Actions for ${notebook.name}`} actions={menu.actions} />
      </div>
      {menu.dialogs}
    </li>
  );
}
