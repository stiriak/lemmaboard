/**
 * Every notebook (also the ones hidden from the rail), with a "Show on rail" switch for each.
 * Opened from the bottom of the rail; a hidden notebook is two taps away.
 */
import { Link } from 'react-router';
import { Dialog } from '../../shared/Dialog.tsx';
import { paletteStyle } from '../../shared/palette.ts';
import { useUpdateNotebookPrefs } from '../tree/actions.ts';
import { activeNotebooks, useTree } from '../tree/useTree.ts';
import styles from './AllNotebooksDialog.module.css';

export function AllNotebooksDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
}) {
  const { data: tree } = useTree();
  const updatePrefs = useUpdateNotebookPrefs();
  const notebooks = tree ? activeNotebooks(tree) : [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="All notebooks">
      <ul className={styles.list}>
        {notebooks.map((notebook) => (
          <li key={notebook.id} className={styles.row}>
            <span className={styles.swatch} style={paletteStyle(notebook.colour)} aria-hidden />
            <Link
              to={`/notebook/${notebook.id}`}
              className={styles.name}
              onClick={() => onOpenChange(false)}
            >
              {notebook.name}
              {!notebook.showOnRail && <span className={styles.hidden}> (hidden from rail)</span>}
            </Link>
            <label className={styles.toggle}>
              <input
                type="checkbox"
                checked={notebook.showOnRail}
                onChange={(event) =>
                  updatePrefs.mutate({
                    id: notebook.id,
                    changes: { showOnRail: event.target.checked },
                  })
                }
              />
              On rail
            </label>
          </li>
        ))}
      </ul>
      <Link to="/" className={styles.shelf} onClick={() => onOpenChange(false)}>
        Open the bookshelf (also archived notebooks)
      </Link>
    </Dialog>
  );
}
