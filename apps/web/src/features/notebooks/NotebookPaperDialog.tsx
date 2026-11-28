/** The paper that new pages in a notebook start with. Existing pages keep their own. */
import type { Notebook, Paper } from '@lemmaboard/schema';
import { useEffect, useState } from 'react';
import { Button } from '../../shared/Button.tsx';
import { Dialog, DialogButtons } from '../../shared/Dialog.tsx';
import { PaperPicker } from '../paper/PaperPicker.tsx';
import { useUpdateNotebook } from '../tree/actions.ts';

interface Props {
  open: boolean;
  onOpenChange(open: boolean): void;
  notebook: Notebook;
}

export function NotebookPaperDialog({ open, onOpenChange, notebook }: Props) {
  const update = useUpdateNotebook();
  const fromNotebook = (): Paper => ({
    template: notebook.defaultTemplate,
    size: notebook.defaultSize,
    colour: notebook.defaultPaperColour,
  });
  const [paper, setPaper] = useState<Paper>(fromNotebook);

  // Start from the notebook's paper each time the dialog opens, and only then: a reload of the
  // same data while it is open must not undo what was chosen.
  useEffect(() => {
    if (open) setPaper(fromNotebook());
  }, [open]);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Paper for new pages"
      description={`New pages in “${notebook.name}” start with this paper. Existing pages keep theirs.`}
    >
      <PaperPicker paper={paper} onChange={setPaper} />
      <DialogButtons>
        <Button onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button
          variant="primary"
          onClick={() => {
            update.mutate({
              id: notebook.id,
              changes: {
                defaultTemplate: paper.template,
                defaultSize: paper.size,
                defaultPaperColour: paper.colour,
              },
            });
            onOpenChange(false);
          }}
        >
          Save
        </Button>
      </DialogButtons>
    </Dialog>
  );
}
