/**
 * Asks for a name and a colour: used to create or edit notebooks and sections.
 */
import type { PaletteColour } from '@lemmaboard/schema';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from './Button.tsx';
import { ColourPicker } from './ColourPicker.tsx';
import { Dialog, DialogButtons } from './Dialog.tsx';
import formStyles from './Form.module.css';
import { TextField } from './TextField.tsx';

interface NameColourDialogProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  title: string;
  nameLabel: string;
  submitLabel: string;
  initialName: string;
  initialColour: PaletteColour;
  onSubmit(name: string, colour: PaletteColour): void;
}

export function NameColourDialog(props: NameColourDialogProps) {
  const {
    open,
    onOpenChange,
    title,
    nameLabel,
    submitLabel,
    initialName,
    initialColour,
    onSubmit,
  } = props;
  const [name, setName] = useState(initialName);
  const [colour, setColour] = useState(initialColour);

  // Start from the given values each time the dialog opens.
  useEffect(() => {
    if (open) {
      setName(initialName);
      setColour(initialColour);
    }
  }, [open, initialName, initialColour]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    onSubmit(name.trim(), colour);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={title}>
      <form className={formStyles.form} onSubmit={submit}>
        <TextField
          label={nameLabel}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={200}
          required
          autoFocus
        />
        <ColourPicker value={colour} onChange={setColour} />
        <DialogButtons>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!name.trim()}>
            {submitLabel}
          </Button>
        </DialogButtons>
      </form>
    </Dialog>
  );
}
