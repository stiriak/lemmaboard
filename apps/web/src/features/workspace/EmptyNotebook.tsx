/** A notebook without pages: its panels, and a hint where to start. */
import type { Notebook } from '@lemmaboard/schema';
import styles from './Workspace.module.css';
import { WorkspaceFrame } from './WorkspaceFrame.tsx';

export function EmptyNotebook({ notebook }: { notebook: Notebook }) {
  return (
    <WorkspaceFrame notebook={notebook} currentPage={null}>
      <div className={styles.pageArea}>
        <p className={styles.hint}>
          This notebook has no pages yet. Add a section or a page in the panel.
        </p>
      </div>
    </WorkspaceFrame>
  );
}
