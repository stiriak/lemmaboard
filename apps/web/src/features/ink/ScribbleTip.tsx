/**
 * A one-time tip on iPad (spec feature 1): Apple's "Scribble" turns Pencil writing into typed
 * text and can swallow pen strokes in web apps. Shown once per device.
 */
import { Info } from 'lucide-react';
import { Button } from '../../shared/Button.tsx';
import { useInkDeviceStore } from './inkDeviceStore.ts';
import styles from './ScribbleTip.module.css';

/** iPads say they are Macs; a Mac with a touch screen does not exist, so touch tells them apart. */
function isIpad(): boolean {
  return (
    /iPad/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  );
}

export function ScribbleTip() {
  const seen = useInkDeviceStore((state) => state.scribbleTipSeen);
  const change = useInkDeviceStore((state) => state.change);
  if (seen || !isIpad()) return null;
  return (
    <div className={styles.tip} role="note">
      <Info size={18} aria-hidden />
      <p>
        Tip for the Apple Pencil: switch off <strong>Scribble</strong> in the iPad’s Settings →
        Apple Pencil. Otherwise it can swallow pen strokes.
      </p>
      <Button onClick={() => change({ scribbleTipSeen: true })}>Got it</Button>
    </div>
  );
}
