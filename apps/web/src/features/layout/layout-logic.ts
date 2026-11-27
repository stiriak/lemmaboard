/**
 * The rules for layout settings, as plain functions (tested in layout-logic.test.ts).
 */
import {
  defaultLayout,
  defaultSide,
  layoutSettingsSchema,
  type LayoutSettings,
  type SharedLayout,
} from '@lemmaboard/schema';

/** Below this window width the notebook dropdown is used, whatever the setting (spec: ~700 px). */
export const NARROW_WIDTH_PX = 700;

/** What this device keeps in the browser. */
export interface DeviceLayout {
  layout: LayoutSettings;
  /** When the layout was last changed on this device (ISO time), or null if never. */
  changedAt: string | null;
}

/**
 * Whether to take the copy saved by "Use on all my devices": only if it is newer than the
 * last change made on this device. So the button reaches every device, but a later change on
 * one device stays on that device.
 */
export function shouldAdoptShared(device: DeviceLayout, shared: SharedLayout | undefined): boolean {
  if (!shared) return false;
  if (device.changedAt === null) return true;
  return Date.parse(shared.savedAt) > Date.parse(device.changedAt);
}

/** The notebook switcher actually shown: always the dropdown on narrow screens. */
export function effectiveSwitcher(
  layout: LayoutSettings,
  narrow: boolean,
): LayoutSettings['notebookSwitcher'] {
  return narrow ? 'dropdown' : layout.notebookSwitcher;
}

/** Applies a change. Changing the writing hand also moves the panels to the other side. */
export function changeLayout(
  layout: LayoutSettings,
  change: Partial<LayoutSettings>,
): LayoutSettings {
  const next = { ...layout, ...change };
  if (change.handedness && change.handedness !== layout.handedness && change.side === undefined) {
    next.side = defaultSide(change.handedness);
  }
  return next;
}

/** Reads the stored device layout; anything missing or broken falls back to the defaults. */
export function parseDeviceLayout(stored: string | null, hasFinePointer: boolean): DeviceLayout {
  const fallback: DeviceLayout = { layout: defaultLayout(hasFinePointer), changedAt: null };
  if (!stored) return fallback;
  try {
    const data = JSON.parse(stored) as { layout?: unknown; changedAt?: unknown };
    // Fill in settings added in later versions with their defaults.
    const layout = layoutSettingsSchema.safeParse({
      ...fallback.layout,
      ...(data.layout as object),
    });
    if (!layout.success) return fallback;
    const changedAt = typeof data.changedAt === 'string' ? data.changedAt : null;
    return { layout: layout.data, changedAt };
  } catch {
    return fallback;
  }
}
