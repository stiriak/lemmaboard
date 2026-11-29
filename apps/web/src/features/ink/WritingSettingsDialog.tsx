/**
 * Menu → Writing (a dialog over the page): how this device handles pen and touch. Palm
 * rejection (pen-first mode, how long a touch waits for the pen, the palm size, the
 * writing-hand zone) and, folded away, the developer setting: the touch debug overlay.
 * Everything here is per device: an iPad, an Android tablet and a laptop need different values.
 */
import { useId } from 'react';
import { Button } from '../../shared/Button.tsx';
import { Choice } from '../../shared/Choice.tsx';
import { Dialog, DialogButtons } from '../../shared/Dialog.tsx';
import { useLayout } from '../layout/useLayout.ts';
import {
  PALM_RANGES,
  PALM_SETTING_DEFAULTS,
  penFirstOn,
  useInkDeviceStore,
  type PenFirstMode,
} from './inkDeviceStore.ts';
import styles from './WritingSettingsDialog.module.css';

export function WritingSettingsDialog(props: { open: boolean; onOpenChange(open: boolean): void }) {
  return (
    <Dialog {...props} title="Writing">
      <p className={styles.intro}>
        How this device handles pen and touch, so a hand resting on the screen makes no marks,
        scrolls or undos. These settings are for this device only.
      </p>
      <PalmSettings />
      <DeveloperSettings />
      <DialogButtons>
        <Button variant="primary" onClick={() => props.onOpenChange(false)}>
          Done
        </Button>
      </DialogButtons>
    </Dialog>
  );
}

function PalmSettings() {
  const settings = useInkDeviceStore();
  const change = settings.change;
  const { handedness } = useLayout();
  const on = penFirstOn(settings);
  const side = handedness === 'right' ? 'right' : 'left';

  return (
    <div className={styles.groups}>
      <Choice<PenFirstMode>
        legend="Pen-first mode"
        value={settings.penFirst}
        onChange={(penFirst) => change({ penFirst })}
        options={[
          [
            'auto',
            'Automatic',
            `on once a pen has written on this device (now ${on ? 'on' : 'off'})`,
          ],
          ['on', 'On', 'fingers never draw, and a touch right before the pen is taken back'],
          ['off', 'Off', 'for devices without a pen'],
        ]}
        note={
          settings.fingerDraws
            ? '“Draw with finger” is on in the toolbar: touches are not taken back while it is on.'
            : '“Draw with finger” in the toolbar lets a finger draw again.'
        }
      />
      <Slider
        label="Hand before pen"
        unit="ms"
        value={settings.takeBackMs}
        range={PALM_RANGES.takeBackMs}
        onChange={(takeBackMs) => change({ takeBackMs })}
        hint="In pen-first mode a touch scrolls at once. If the pen comes within this time, the touch was your hand: the page goes back to where it was. 0 = off."
      />
      <Slider
        label="Palm size"
        unit="px"
        value={settings.palmSizePx}
        range={PALM_RANGES.palmSizePx}
        onChange={(palmSizePx) => change({ palmSizePx })}
        hint="Touches bigger than this are ignored, also for scrolling. The debug overlay below shows how big a fingertip is on this device (an iPad reports about 63 px)."
      />
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={settings.writingHandZone}
          onChange={(event) => change({ writingHandZone: event.target.checked })}
        />
        Ignore touches next to the writing hand
      </label>
      <p className={styles.hint}>
        While you write, and for a moment after, touches to the {side} of and below the pen are
        ignored ({handedness}-handed: change it in Menu → Layout).
      </p>
      {settings.writingHandZone && (
        <Slider
          label="After the pen lifts"
          unit="s"
          value={settings.handZoneMs / 1000}
          range={{
            min: PALM_RANGES.handZoneMs.min / 1000,
            max: PALM_RANGES.handZoneMs.max / 1000,
            step: PALM_RANGES.handZoneMs.step / 1000,
          }}
          onChange={(seconds) => change({ handZoneMs: Math.round(seconds * 1000) })}
          hint="How long touches next to the writing hand stay ignored after the pen lifts (your hand often stays on the glass between letters)."
        />
      )}
      <div>
        <Button onClick={() => change(PALM_SETTING_DEFAULTS)}>Back to the standard</Button>
      </div>
    </div>
  );
}

function Slider(props: {
  label: string;
  unit: string;
  value: number;
  range: { min: number; max: number; step: number };
  onChange(value: number): void;
  hint: string;
}) {
  const id = useId();
  return (
    <div className={styles.slider}>
      <label htmlFor={id} className={styles.sliderLabel}>
        {props.label}: <output htmlFor={id}>{`${props.value} ${props.unit}`}</output>
      </label>
      <input
        id={id}
        type="range"
        {...props.range}
        value={props.value}
        onChange={(event) => props.onChange(Number(event.target.value))}
      />
      <p className={styles.hint}>{props.hint}</p>
    </div>
  );
}

function DeveloperSettings() {
  const debugOverlay = useInkDeviceStore((state) => state.debugOverlay);
  const change = useInkDeviceStore((state) => state.change);
  return (
    <details className={styles.developer}>
      <summary>For developers</summary>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={debugOverlay}
          onChange={(event) => change({ debugOverlay: event.target.checked })}
        />
        Show the touch debug overlay
      </label>
      <p className={styles.hint}>
        Shows every pen, finger and mouse contact on the page: what the device reports (kind, size
        in pixels, pressure) and whether Lemmaboard used it (✓) or ignored it (✗), and why. The
        newest contacts are listed in the top-left corner, for screenshots.
      </p>
    </details>
  );
}
