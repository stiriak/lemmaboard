/** The paper that new pages in a notebook start with. Existing pages keep their own. */
import type { Notebook, PaperSize, PaperTemplate } from '@lemmaboard/schema';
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
  const [paper, setPaper] = useState<{ template: PaperTemplate; size: PaperSize }>({
    template: notebook.defaultTemplate,
    size: notebook.defaultSize,
  });

  // Start from the notebook's paper each time the dialog opens, and only then: a reload of the
  // same data while it is open must not undo what was chosen.
  useEffect(() => {
    if (open) setPaper({ template: notebook.defaultTemplate, size: notebook.defaultSize });
  }, [open]);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Paper for new pages"
      description={`New pages in “${notebook.name}” start with this paper. Existing pages keep theirs.`}
    >
      <PaperPicker template={paper.template} size={paper.size} onChange={setPaper} />
      <DialogButtons>
        <Button onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button
          variant="primary"
          onClick={() => {
            update.mutate({
              id: notebook.id,
              changes: { defaultTemplate: paper.template, defaultSize: paper.size },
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
