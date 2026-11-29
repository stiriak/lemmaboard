/**
 * Palm rejection's settings (Menu → Writing, per device) handed to the page's engine, with the
 * writing hand from Menu → Layout.
 */
import type { InkEngine } from '@lemmaboard/ink-engine';
import { useEffect } from 'react';
import { useLayout } from '../layout/useLayout.ts';
import { penFirstOn, useInkDeviceStore } from './inkDeviceStore.ts';

export function usePalmRejection(engine: InkEngine | null): void {
  const penFirst = useInkDeviceStore(penFirstOn);
  const takeBackMs = useInkDeviceStore((state) => state.takeBackMs);
  const palmSizePx = useInkDeviceStore((state) => state.palmSizePx);
  const writingHandZone = useInkDeviceStore((state) => state.writingHandZone);
  const handZoneMs = useInkDeviceStore((state) => state.handZoneMs);
  const { handedness } = useLayout();
  useEffect(
    () =>
      engine?.setPalmRejection({
        penFirst,
        takeBackMs,
        palmSizePx,
        writingHandZone,
        handZoneMs,
        handedness,
      }),
    [engine, penFirst, takeBackMs, palmSizePx, writingHandZone, handZoneMs, handedness],
  );
}

/**
 * A pen touched the screen. The first time on this device, "automatic" pen-first mode switches
 * on, and fingers stop drawing (the spec: once a pen was used, touch never draws; "Draw with
 * finger" in the toolbar can switch it back on).
 */
export function penUsed(): void {
  const state = useInkDeviceStore.getState();
  if (state.penSeen) return;
  state.change({ penSeen: true, ...(state.penFirst === 'auto' && { fingerDraws: false }) });
}
