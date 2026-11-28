/**
 * Menu → Pen (a dialog over the page): the default pen colour and width, saved with the user (the same on all
 * devices). Choosing it here also makes it the pen in use on this device; on another device it
 * is the pen until something else is chosen in the toolbar. Changes are saved at once.
 */
import {
  DEFAULT_PEN,
  MAX_PEN_WIDTH_MM,
  MIN_PEN_WIDTH_MM,
  PEN_WIDTHS,
  type PenSettings,
  type UserSettings,
} from '@lemmaboard/schema';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from '../../api/client.ts';
import { Button } from '../../shared/Button.tsx';
import { Dialog, DialogButtons } from '../../shared/Dialog.tsx';
import { ColourPicker } from '../../shared/ColourPicker.tsx';
import { Message } from '../../shared/Message.tsx';
import { TextField } from '../../shared/TextField.tsx';
import { SETTINGS_KEY, useUserSettings } from '../layout/useSharedLayout.ts';
import { useInkDeviceStore } from './inkDeviceStore.ts';
import styles from './PenSettingsDialog.module.css';

export function PenSettingsDialog(props: { open: boolean; onOpenChange(open: boolean): void }) {
  return (
    <Dialog {...props} title="Pen" wide>
      <PenSettings />
      <DialogButtons>
        <Button variant="primary" onClick={() => props.onOpenChange(false)}>
          Done
        </Button>
      </DialogButtons>
    </Dialog>
  );
}

/** Changes are saved at once, so the dialog only needs "Done". */
function PenSettings() {
  const pen = useUserSettings().data?.pen ?? DEFAULT_PEN;
  const save = useSavePen();
  const [widthText, setWidthText] = useState(String(pen.width));
  useEffect(() => setWidthText(String(pen.width)), [pen.width]);

  const change = (changes: Partial<PenSettings>) => save.mutate({ ...pen, ...changes });

  function saveTypedWidth() {
    const width = Number(widthText.replace(',', '.'));
    if (Number.isFinite(width) && width >= MIN_PEN_WIDTH_MM && width <= MAX_PEN_WIDTH_MM) {
      if (width !== pen.width) change({ width: Math.round(width * 100) / 100 });
    } else {
      setWidthText(String(pen.width));
    }
  }

  return (
    <>
      <p className={styles.intro}>
        Your usual pen, on all your devices. Choosing it here also takes it into use on this device.
        A colour or width chosen in the toolbar above a page stays until you change it again.
      </p>
      {save.error && <Message kind="error">Not saved: {save.error.message}</Message>}

      <div className={styles.groups}>
        <ColourPicker
          label="Default colour"
          ink
          value={pen.colour}
          onChange={(colour) => change({ colour })}
        />

        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>Default width</legend>
          <div className={styles.presets}>
            {PEN_WIDTHS.map(({ label, width }) => (
              <Button
                key={width}
                aria-pressed={pen.width === width}
                className={styles.preset}
                onClick={() => change({ width })}
              >
                {label} ({width} mm)
              </Button>
            ))}
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              saveTypedWidth();
            }}
          >
            <TextField
              label="Width in mm"
              type="number"
              inputMode="decimal"
              min={MIN_PEN_WIDTH_MM}
              max={MAX_PEN_WIDTH_MM}
              step={0.05}
              value={widthText}
              hint={`Any width from ${MIN_PEN_WIDTH_MM} to ${MAX_PEN_WIDTH_MM} mm. With a pen, pressing harder makes the line wider.`}
              onChange={(event) => setWidthText(event.target.value)}
              onBlur={saveTypedWidth}
            />
          </form>
        </fieldset>
      </div>
    </>
  );
}

function useSavePen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (pen: PenSettings) =>
      api<PenSettings>('/api/v1/settings/pen', { method: 'PUT', body: pen }),
    // Show the new choice at once; the server's answer confirms it.
    onMutate: (pen) => {
      queryClient.setQueryData<UserSettings>(SETTINGS_KEY, (old) => ({ ...old, pen }));
      useInkDeviceStore.getState().change({ pen });
    },
    onError: () => void queryClient.invalidateQueries({ queryKey: SETTINGS_KEY }),
  });
}
