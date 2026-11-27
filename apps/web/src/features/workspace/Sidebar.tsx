/**
 * The "tree" panel: the notebook's name and menu (or the notebook dropdown), and all its
 * sections, each folding open to show its pages.
 */
import type { Notebook } from '@lemmaboard/schema';
import { ArrowLeft, FolderPlus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../shared/Button.tsx';
import { NotebookHeading } from '../navigation/NotebookHeading.tsx';
import { useNewSection } from '../navigation/useNewSection.ts';
import { sectionsOf, useTree } from '../tree/useTree.ts';
import { SectionTree } from './SectionTree.tsx';
import styles from './Sidebar.module.css';

interface SidebarProps {
  notebook: Notebook;
  currentPageId: string | null;
  className?: string;
}

export function Sidebar({ notebook, currentPageId, className }: SidebarProps) {
  const { data: tree } = useTree();
  const sections = tree ? sectionsOf(tree, notebook.id) : [];
  const newSection = useNewSection(notebook);
  // A section created here starts with its name ready to be typed over.
  const [newSectionId, setNewSectionId] = useState<string | null>(null);

  return (
    <nav
      className={`${styles.sidebar} ${className ?? ''}`}
      aria-label={`Sections and pages of ${notebook.name}`}
    >
      <Link to="/" className={styles.back}>
        <ArrowLeft size={16} aria-hidden />
        All notebooks
      </Link>
      <div className={styles.notebook}>
        <NotebookHeading notebook={notebook} />
      </div>
      <div className={styles.scroll}>
        <SectionTree
          sections={sections}
          currentPageId={currentPageId}
          newSectionId={newSectionId}
        />
        <Button
          variant="plain"
          className={styles.add}
          onClick={() => setNewSectionId(newSection())}
        >
          <FolderPlus size={18} aria-hidden />
          New section
        </Button>
      </div>
    </nav>
  );
}
