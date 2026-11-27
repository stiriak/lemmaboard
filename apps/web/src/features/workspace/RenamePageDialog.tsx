import type { PageSummary } from '@lemmaboard/schema';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '../../shared/Button.tsx';
import { Dialog, DialogButtons } from '../../shared/Dialog.tsx';
import formStyles from '../../shared/Form.module.css';
import { TextField } from '../../shared/TextField.tsx';
import { useUpdatePage } from '../tree/actions.ts';

interface Props {
  open: boolean;
  onOpenChange(open: boolean): void;
  page: PageSummary;
}

export function RenamePageDialog({ open, onOpenChange, page }: Props) {
  const update = useUpdatePage();
  const [title, setTitle] = useState(page.title);
  useEffect(() => {
    if (open) setTitle(page.title);
  }, [open, page.title]);

  function submit(event: FormEvent) {
    event.preventDefault();
    update.mutate({ id: page.id, changes: { title: title.trim() } });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Rename page">
      <form className={formStyles.form} onSubmit={submit}>
        <TextField
          label="Title"
          value={title}
          maxLength={300}
          onChange={(event) => setTitle(event.target.value)}
          autoFocus
        />
        <DialogButtons>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="submit" variant="primary">
            Save
          </Button>
        </DialogButtons>
      </form>
    </Dialog>
  );
}
