/**
 * Menu → Writing (a dialog over the page): how this device handles pen and touch. Phase 3c
 * step 2 adds palm rejection here (pen-first mode, hold-back time, palm size, writing-hand
 * zone); for now it holds the developer setting: the touch debug overlay.
 * Everything here is per device: an iPad, an Android tablet and a laptop need different values.
 */
import { Button } from '../../shared/Button.tsx';
import { Dialog, DialogButtons } from '../../shared/Dialog.tsx';
import { useInkDeviceStore } from './inkDeviceStore.ts';
import styles from './WritingSettingsDialog.module.css';

export function WritingSettingsDialog(props: { open: boolean; onOpenChange(open: boolean): void }) {
  const debugOverlay = useInkDeviceStore((state) => state.debugOverlay);
  const change = useInkDeviceStore((state) => state.change);
  return (
    <Dialog {...props} title="Writing">
      <p className={styles.intro}>
        How this device handles pen and touch. These settings are for this device only.
      </p>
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
      <DialogButtons>
        <Button variant="primary" onClick={() => props.onOpenChange(false)}>
          Done
        </Button>
      </DialogButtons>
    </Dialog>
  );
}
