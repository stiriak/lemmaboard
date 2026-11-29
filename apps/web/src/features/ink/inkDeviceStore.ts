/**
 * Ink settings that belong to this device, not the user: the tool in use (a laptop with a
 * mouse and a tablet often want different tools), "Draw with finger" (a tablet without a pen
 * wants it, a computer does not), whether the Scribble tip was seen, palm rejection and the
 * touch debug overlay (Menu → Writing: an iPad, an Android tablet and a laptop need different
 * values). Saved in this browser.
 *
 * The pens' colours and widths and the eraser are saved with the user (toolSettings.ts). Until
 * Phase 3b step 5 they were kept here; `LEGACY_DEVICE_TOOLS` is what this device had then, read
 * once so it can be taken over into the user's settings.
 */
import { PALM_DEFAULTS, type Tool } from '@lemmaboard/ink-engine';
import { create } from 'zustand';

const STORAGE_KEY = 'lemmaboard.ink';

/** Pen-first mode: automatic = on once a pen has been used on this device. */
export type PenFirstMode = 'auto' | 'on' | 'off';

interface InkDeviceSettings {
  tool: Tool;
  fingerDraws: boolean;
  scribbleTipSeen: boolean;
  debugOverlay: boolean;
  penFirst: PenFirstMode;
  /** A pen has touched the screen on this device (switches "automatic" pen-first mode on). */
  penSeen: boolean;
  takeBackMs: number;
  palmSizePx: number;
  writingHandZone: boolean;
  handZoneMs: number;
}

const DEFAULTS: InkDeviceSettings = {
  tool: 'pen',
  fingerDraws: false,
  scribbleTipSeen: false,
  debugOverlay: false,
  penFirst: 'auto',
  penSeen: false,
  ...PALM_DEFAULTS,
};

/** What the sliders in Menu → Writing allow. */
export const PALM_RANGES = {
  takeBackMs: { min: 0, max: 300, step: 10 },
  palmSizePx: { min: 60, max: 300, step: 10 },
  handZoneMs: { min: 0, max: 2000, step: 100 },
} as const;

/** The palm rejection settings, for "Back to the standard". */
export const PALM_SETTING_DEFAULTS = {
  penFirst: DEFAULTS.penFirst,
  takeBackMs: DEFAULTS.takeBackMs,
  palmSizePx: DEFAULTS.palmSizePx,
  writingHandZone: DEFAULTS.writingHandZone,
  handZoneMs: DEFAULTS.handZoneMs,
} as const;

/** Pen-first mode is on: set so, or automatic and a pen was used here. */
export const penFirstOn = (settings: Pick<InkDeviceSettings, 'penFirst' | 'penSeen'>) =>
  settings.penFirst === 'on' || (settings.penFirst === 'auto' && settings.penSeen);

const TOOLS: readonly Tool[] = ['pen', 'pencil', 'highlighter', 'eraser', 'lasso', 'laser'];

function stored(): Record<string, unknown> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    return typeof saved === 'object' && saved !== null ? (saved as Record<string, unknown>) : {};
  } catch {
    return {}; // storage blocked or broken
  }
}

/** The pens and eraser this device kept before step 5 (checked when taken over). */
export const LEGACY_DEVICE_TOOLS = (() => {
  const { pen, pencil, highlighter, eraser } = stored();
  return { pen, pencil, highlighter, eraser };
})();

/** What was saved, checked field by field: anything broken or missing gets its default. */
function load(): InkDeviceSettings {
  const saved = stored();
  return {
    tool: TOOLS.includes(saved.tool as Tool) ? (saved.tool as Tool) : DEFAULTS.tool,
    fingerDraws: saved.fingerDraws === true,
    scribbleTipSeen: saved.scribbleTipSeen === true,
    debugOverlay: saved.debugOverlay === true,
    penFirst: (['auto', 'on', 'off'] as const).includes(saved.penFirst as PenFirstMode)
      ? (saved.penFirst as PenFirstMode)
      : DEFAULTS.penFirst,
    penSeen: saved.penSeen === true,
    takeBackMs: inRange(saved.takeBackMs, PALM_RANGES.takeBackMs, DEFAULTS.takeBackMs),
    palmSizePx: inRange(saved.palmSizePx, PALM_RANGES.palmSizePx, DEFAULTS.palmSizePx),
    writingHandZone: saved.writingHandZone !== false,
    handZoneMs: inRange(saved.handZoneMs, PALM_RANGES.handZoneMs, DEFAULTS.handZoneMs),
  };
}

function inRange(value: unknown, range: { min: number; max: number }, fallback: number): number {
  return typeof value === 'number' && value >= range.min && value <= range.max ? value : fallback;
}

interface InkDeviceState extends InkDeviceSettings {
  change(change: Partial<InkDeviceSettings>): void;
}

export const useInkDeviceStore = create<InkDeviceState>((set, get) => ({
  ...load(),
  change: (change) => {
    set(change);
    // Only the settings (the state also holds `change` itself).
    const settings = Object.fromEntries(
      Object.keys(DEFAULTS).map((key) => [key, get()[key as keyof InkDeviceSettings]]),
    );
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Not saved; it still applies until the page is reloaded.
    }
  },
}));
