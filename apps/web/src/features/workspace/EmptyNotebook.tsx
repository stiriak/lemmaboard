/** A notebook without pages: the sidebar, and a hint where to start. */
import type { Notebook } from '@lemmaboard/schema';
import { Sidebar } from './Sidebar.tsx';
import styles from './Workspace.module.css';

export function EmptyNotebook({ notebook }: { notebook: Notebook }) {
  return (
    <div className={styles.workspace}>
      <Sidebar notebook={notebook} currentPageId={null} />
      <div className={styles.pageArea}>
        <p className={styles.hint}>
          This notebook has no pages yet. Add a section or a page in the panel.
        </p>
      </div>
    </div>
  );
}
