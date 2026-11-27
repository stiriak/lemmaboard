/**
 * Moves a page to another section, also in another notebook (to the end of that section).
 * The same as dragging, but works everywhere and without a mouse or finger.
 */
import type { PageSummary } from '@lemmaboard/schema';
import { useEffect, useState } from 'react';
import { Button } from '../../shared/Button.tsx';
import { markJustMoved } from '../../shared/justMoved.ts';
import { Dialog, DialogButtons } from '../../shared/Dialog.tsx';
import formStyles from '../../shared/Form.module.css';
import { SelectField } from '../../shared/SelectField.tsx';
import { useUpdatePage } from '../tree/actions.ts';
import { sortKeyForMove } from '../tree/moves.ts';
import { activeNotebooks, pagesOf, pageTitle, sectionsOf, useTree } from '../tree/useTree.ts';

interface Props {
  open: boolean;
  onOpenChange(open: boolean): void;
  page: PageSummary;
}

export function MovePageDialog({ open, onOpenChange, page }: Props) {
  const { data: tree } = useTree();
  const update = useUpdatePage();
  const currentNotebookId = tree?.sections.find((s) => s.id === page.sectionId)?.notebookId ?? '';
  const [notebookId, setNotebookId] = useState(currentNotebookId);
  const [sectionId, setSectionId] = useState(page.sectionId);

  useEffect(() => {
    if (open) {
      setNotebookId(currentNotebookId);
      setSectionId(page.sectionId);
    }
  }, [open, currentNotebookId, page.sectionId]);

  if (!tree) return null;
  const notebooks = activeNotebooks(tree);
  const sections = sectionsOf(tree, notebookId);

  function chooseNotebook(id: string) {
    setNotebookId(id);
    setSectionId(sectionsOf(tree!, id)[0]?.id ?? '');
  }

  function move() {
    if (!sectionId || sectionId === page.sectionId) return onOpenChange(false);
    const target = pagesOf(tree!, sectionId);
    update.mutate({
      id: page.id,
      changes: { sectionId, sortKey: sortKeyForMove(target, page.id, target.length) },
    });
    markJustMoved(page.id);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={`Move “${pageTitle(page)}”`}>
      <div className={formStyles.form}>
        <SelectField
          label="Notebook"
          value={notebookId}
          onChange={(e) => chooseNotebook(e.target.value)}
        >
          {notebooks.map((notebook) => (
            <option key={notebook.id} value={notebook.id}>
              {notebook.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Section"
          value={sectionId}
          onChange={(e) => setSectionId(e.target.value)}
          disabled={sections.length === 0}
        >
          {sections.length === 0 && <option value="">This notebook has no sections</option>}
          {sections.map((section) => (
            <option key={section.id} value={section.id}>
              {section.name}
            </option>
          ))}
        </SelectField>
        <DialogButtons>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" onClick={move} disabled={!sectionId}>
            Move
          </Button>
        </DialogButtons>
      </div>
    </Dialog>
  );
}
