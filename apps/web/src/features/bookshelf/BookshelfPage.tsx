/**
 * The home screen: every notebook as a cover, and an "Archived" shelf below.
 */
import { PALETTE_COLOURS } from '@lemmaboard/schema';
import { BookPlus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../shared/Button.tsx';
import { Message } from '../../shared/Message.tsx';
import { NameColourDialog } from '../../shared/NameColourDialog.tsx';
import screen from '../../shared/Screen.module.css';
import { useNewNotebook } from '../notebooks/useNewNotebook.ts';
import { activeNotebooks, archivedNotebooks, useTree } from '../tree/useTree.ts';
import styles from './BookshelfPage.module.css';
import { NotebookCover } from './NotebookCover.tsx';

export function BookshelfPage() {
  const { data: tree, error } = useTree();
  const [creating, setCreating] = useState(false);
  const newNotebook = useNewNotebook();

  if (error) {
    return (
      <div className={screen.screen}>
        <Message kind="error">{error.message}</Message>
      </div>
    );
  }
  if (!tree) return <p className={screen.screen}>Loading…</p>;

  const active = activeNotebooks(tree);
  const archived = archivedNotebooks(tree);
  // Each new notebook gets the next palette colour, so neighbours look different.
  const nextColour = PALETTE_COLOURS[tree.notebooks.length % PALETTE_COLOURS.length]!;

  return (
    <div className={screen.screen}>
      <div className={styles.header}>
        <h1>Notebooks</h1>
        <Button variant="primary" onClick={() => setCreating(true)}>
          <BookPlus size={18} aria-hidden />
          New notebook
        </Button>
      </div>

      {active.length === 0 ? (
        <p className={styles.empty}>No notebooks yet. Start with “New notebook”.</p>
      ) : (
        <ul className={styles.shelf} aria-label="Notebooks">
          {active.map((notebook) => (
            <NotebookCover key={notebook.id} notebook={notebook} />
          ))}
        </ul>
      )}

      {archived.length > 0 && (
        <details className={styles.archive}>
          <summary>Archived ({archived.length})</summary>
          <ul className={styles.shelf} aria-label="Archived notebooks">
            {archived.map((notebook) => (
              <NotebookCover key={notebook.id} notebook={notebook} />
            ))}
          </ul>
        </details>
      )}

      <NameColourDialog
        open={creating}
        onOpenChange={setCreating}
        title="New notebook"
        nameLabel="Name"
        submitLabel="Create"
        initialName=""
        initialColour={nextColour}
        onSubmit={(name, colour) => void newNotebook(name, colour)}
      />
    </div>
  );
}
