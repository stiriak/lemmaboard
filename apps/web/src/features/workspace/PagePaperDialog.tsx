/** Changes the paper (pattern, size and colour) of one page. */
import type { PageSummary, Paper } from '@lemmaboard/schema';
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
  const fromPage = (): Paper => ({
    template: page.template,
    size: page.size,
    colour: page.paperColour,
  });
  const [paper, setPaper] = useState<Paper>(fromPage);
  // Start from the page's paper each time the dialog opens, and only then: a reload of the
  // same data while it is open must not undo what was chosen.
  useEffect(() => {
    if (open) setPaper(fromPage());
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Paper for this page">
      <PaperPicker paper={paper} onChange={setPaper} />
      <DialogButtons>
        <Button onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button
          variant="primary"
          onClick={() => {
            update.mutate({
              id: page.id,
              changes: { template: paper.template, size: paper.size, paperColour: paper.colour },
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
