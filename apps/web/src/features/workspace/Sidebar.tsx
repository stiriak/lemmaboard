/**
 * The panel next to the page: the notebook's name and menu, and its sections with their pages.
 * (Phase 2, commit 4 adds the other layouts: rail or dropdown, tabs or tree, left or right.)
 */
import { newId, sortKeyBetween, type Notebook } from '@lemmaboard/schema';
import { ArrowLeft, FolderPlus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../shared/Button.tsx';
import { InlineEdit } from '../../shared/InlineEdit.tsx';
import { ActionMenu } from '../../shared/Menu.tsx';
import { paletteStyle } from '../../shared/palette.ts';
import { useNotebookMenu } from '../notebooks/useNotebookMenu.tsx';
import { useCreateSection } from '../tree/actions.ts';
import { sectionsOf, useTree } from '../tree/useTree.ts';
import { SectionTree } from './SectionTree.tsx';
import styles from './Sidebar.module.css';

export function Sidebar({
  notebook,
  currentPageId,
}: {
  notebook: Notebook;
  currentPageId: string | null;
}) {
  const { data: tree } = useTree();
  const menu = useNotebookMenu(notebook);
  const createSection = useCreateSection();
  const sections = tree ? sectionsOf(tree, notebook.id) : [];
  // A section created here starts with its name ready to be typed over.
  const [newSectionId, setNewSectionId] = useState<string | null>(null);

  function newSection() {
    const id = newId();
    createSection.mutate({
      id,
      notebookId: notebook.id,
      name: `Section ${sections.length + 1}`,
      colour: notebook.colour,
      sortKey: sortKeyBetween(sections.at(-1)?.sortKey ?? null, null),
    });
    setNewSectionId(id);
  }

  return (
    <nav className={styles.sidebar} aria-label={`Sections and pages of ${notebook.name}`}>
      <Link to="/" className={styles.back}>
        <ArrowLeft size={16} aria-hidden />
        All notebooks
      </Link>
      <div className={styles.notebook}>
        <span className={styles.swatch} style={paletteStyle(notebook.colour)} aria-hidden />
        {menu.renaming ? (
          <InlineEdit value={notebook.name} label="Notebook name" onDone={menu.finishRename} />
        ) : (
          <h2 className={styles.title}>{notebook.name}</h2>
        )}
        <ActionMenu label={`Actions for ${notebook.name}`} actions={menu.actions} />
      </div>

      <div className={styles.scroll}>
        <SectionTree
          sections={sections}
          currentPageId={currentPageId}
          newSectionId={newSectionId}
        />
        <Button variant="plain" className={styles.add} onClick={newSection}>
          <FolderPlus size={18} aria-hidden />
          New section
        </Button>
      </div>

      {menu.dialogs}
    </nav>
  );
}
