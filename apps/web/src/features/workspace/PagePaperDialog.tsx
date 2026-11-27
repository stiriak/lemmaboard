/** Changes the paper (pattern and size) of one page. */
import type { PageSummary, PaperSize, PaperTemplate } from '@lemmaboard/schema';
import { useEffect, useState } from 'react';
import { Button } from '../../shared/Button.tsx';
import { Dialog, DialogButtons } from '../../shared/Dialog.tsx';
import { PaperPicker } from '../paper/PaperPicker.tsx';
import { useUpdatePage } from '../tree/actions.ts';

interface Props {
  open: boolean;
  onOpenChange(open: boolean): void;
  page: PageSummary;
}

export function PagePaperDialog({ open, onOpenChange, page }: Props) {
  const update = useUpdatePage();
  const [paper, setPaper] = useState<{ template: PaperTemplate; size: PaperSize }>({
    template: page.template,
    size: page.size,
  });
  // Start from the page's paper each time the dialog opens, and only then: a reload of the
  // same data while it is open must not undo what was chosen.
  useEffect(() => {
    if (open) setPaper({ template: page.template, size: page.size });
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Paper for this page">
      <PaperPicker template={paper.template} size={paper.size} onChange={setPaper} />
      <DialogButtons>
        <Button onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button
          variant="primary"
          onClick={() => {
            update.mutate({ id: page.id, changes: { template: paper.template, size: paper.size } });
            onOpenChange(false);
          }}
        >
          Save
        </Button>
      </DialogButtons>
    </Dialog>
  );
}
