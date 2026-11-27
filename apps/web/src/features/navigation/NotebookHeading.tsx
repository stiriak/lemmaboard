/**
 * The notebook's name with its menu, above the sections. With the dropdown layout (or on a
 * narrow screen) the name is the dropdown button for switching notebooks.
 */
import type { Notebook } from '@lemmaboard/schema';
import { InlineEdit } from '../../shared/InlineEdit.tsx';
import { ActionMenu } from '../../shared/Menu.tsx';
import { paletteStyle } from '../../shared/palette.ts';
import { useLayout } from '../layout/useLayout.ts';
import { useNotebookMenu } from '../notebooks/useNotebookMenu.tsx';
import styles from './NotebookHeading.module.css';
import { NotebookDropdown } from './NotebookDropdown.tsx';

export function NotebookHeading({ notebook }: { notebook: Notebook }) {
  const menu = useNotebookMenu(notebook);
  const { notebookSwitcher } = useLayout();

  let name;
  if (menu.renaming) {
    name = <InlineEdit value={notebook.name} label="Notebook name" onDone={menu.finishRename} />;
  } else if (notebookSwitcher === 'dropdown') {
    name = <NotebookDropdown current={notebook} />;
  } else {
    name = (
      <>
        <span className={styles.swatch} style={paletteStyle(notebook.colour)} aria-hidden />
        <h2 className={styles.title}>{notebook.name}</h2>
      </>
    );
  }

  return (
    <div className={styles.heading}>
      {name}
      <ActionMenu label={`Actions for ${notebook.name}`} actions={menu.actions} />
      {menu.dialogs}
    </div>
  );
}
