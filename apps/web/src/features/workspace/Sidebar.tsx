/**
 * The panel next to the page: the notebook's name and menu, and its sections with their pages.
 * (Phase 2, commit 4 adds the other layouts: rail or dropdown, tabs or tree, left or right.)
 */
import { newId, sortKeyBetween, type Notebook } from '@lemmaboard/schema';
import { ArrowLeft, FolderPlus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../shared/Button.tsx';
import { ActionMenu } from '../../shared/Menu.tsx';
import { NameColourDialog } from '../../shared/NameColourDialog.tsx';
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
  const [creating, setCreating] = useState(false);
  const sections = tree ? sectionsOf(tree, notebook.id) : [];

  return (
    <nav className={styles.sidebar} aria-label={`Sections and pages of ${notebook.name}`}>
      <Link to="/" className={styles.back}>
        <ArrowLeft size={16} aria-hidden />
        All notebooks
      </Link>
      <div className={styles.notebook}>
        <span className={styles.swatch} style={paletteStyle(notebook.colour)} aria-hidden />
        <h2 className={styles.title}>{notebook.name}</h2>
        <ActionMenu label={`Actions for ${notebook.name}`} actions={menu.actions} />
      </div>

      <div className={styles.scroll}>
        <SectionTree sections={sections} currentPageId={currentPageId} />
        <Button variant="plain" className={styles.add} onClick={() => setCreating(true)}>
          <FolderPlus size={18} aria-hidden />
          New section
        </Button>
      </div>

      {menu.dialogs}
      <NameColourDialog
        open={creating}
        onOpenChange={setCreating}
        title="New section"
        nameLabel="Name"
        submitLabel="Create"
        initialName={`Section ${sections.length + 1}`}
        initialColour={notebook.colour}
        onSubmit={(name, colour) =>
          createSection.mutate({
            id: newId(),
            notebookId: notebook.id,
            name,
            colour,
            sortKey: sortKeyBetween(sections.at(-1)?.sortKey ?? null, null),
          })
        }
      />
    </nav>
  );
}
