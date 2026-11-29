/**
 * The lasso's options in the toolbar: Recolour (a small popover with the pen colours), Copy,
 * Duplicate, Paste and Delete. They are always shown, greyed out while nothing is selected
 * (Paste: until something was copied), and they take no more room than a pen's colours and
 * widths: on the iPad, a toolbar that changed size wrapped onto another row and made the page
 * jump under the pen.
 */
import * as Popover from '@radix-ui/react-popover';
import type { InkColour } from '@lemmaboard/schema';
import { ClipboardPaste, Copy, CopyPlus, Palette, Trash2, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../shared/Button.tsx';
import { inkColourLabel, inkSwatchStyle } from '../../shared/palette.ts';
import styles from './PenToolbar.module.css';

export interface LassoActionHandlers {
  onRecolour(colour: InkColour): void;
  onCopy(): void;
  onPaste(): void;
  onDuplicate(): void;
  onDelete(): void;
}

interface LassoActionsProps extends LassoActionHandlers {
  /** How many strokes are selected. */
  selected: number;
  canPaste: boolean;
  /** The pen's colour slots (own colours included), offered for recolouring. */
  colours: readonly InkColour[];
  tone: 'light' | 'dark';
}

export function LassoActions(props: LassoActionsProps) {
  const { selected, canPaste, tone } = props;
  const none = selected === 0;
  return (
    <div className={styles.group} role="group" aria-label="Selection">
      <Recolour disabled={none} colours={props.colours} tone={tone} onRecolour={props.onRecolour} />
      <Action Icon={Copy} label="Copy (Ctrl+C)" onClick={props.onCopy} disabled={none} />
      <Action Icon={CopyPlus} label="Duplicate" onClick={props.onDuplicate} disabled={none} />
      <Action
        Icon={ClipboardPaste}
        label="Paste (Ctrl+V)"
        onClick={props.onPaste}
        disabled={!canPaste}
      />
      <Action Icon={Trash2} label="Delete (Delete key)" onClick={props.onDelete} disabled={none} />
    </div>
  );
}

/** "Recolour": opens the pen colours next to the button; choosing one closes it again. */
function Recolour(props: {
  disabled: boolean;
  colours: readonly InkColour[];
  tone: 'light' | 'dark';
  onRecolour(colour: InkColour): void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open && !props.disabled} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button variant="plain" disabled={props.disabled} aria-label="Recolour" title="Recolour">
          <Palette size={18} aria-hidden />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className={styles.popover} align="start" sideOffset={4}>
          <div className={styles.swatches} role="group" aria-label="Recolour selection">
            {props.colours.map((colour) => (
              <button
                key={colour}
                type="button"
                className={styles.colour}
                style={inkSwatchStyle(colour, props.tone)}
                aria-label={`Recolour to ${inkColourLabel(colour)}`}
                title={inkColourLabel(colour)}
                onClick={() => {
                  props.onRecolour(colour);
                  setOpen(false);
                }}
              />
            ))}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function Action(props: { Icon: LucideIcon; label: string; onClick(): void; disabled?: boolean }) {
  const { Icon, label, onClick, disabled } = props;
  return (
    <Button variant="plain" onClick={onClick} disabled={disabled} aria-label={label} title={label}>
      <Icon size={18} aria-hidden />
    </Button>
  );
}
