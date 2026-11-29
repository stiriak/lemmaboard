/**
 * Ink settings that belong to this device, not the user: the tool in use (a laptop with a
 * mouse and a tablet often want different tools), "Draw with finger" (a tablet without a pen
 * wants it, a computer does not), whether the Scribble tip was seen, and the touch debug
 * overlay (a developer setting, Menu → Writing). Saved in this browser.
 *
 * The pens' colours and widths and the eraser are saved with the user (toolSettings.ts). Until
 * Phase 3b step 5 they were kept here; `LEGACY_DEVICE_TOOLS` is what this device had then, read
 * once so it can be taken over into the user's settings.
 */
import type { Tool } from '@lemmaboard/ink-engine';
import { create } from 'zustand';

const STORAGE_KEY = 'lemmaboard.ink';

interface InkDeviceSettings {
  tool: Tool;
  fingerDraws: boolean;
  scribbleTipSeen: boolean;
  debugOverlay: boolean;
}

const DEFAULTS: InkDeviceSettings = {
  tool: 'pen',
  fingerDraws: false,
  scribbleTipSeen: false,
  debugOverlay: false,
};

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
  const { tool, fingerDraws, scribbleTipSeen, debugOverlay } = stored();
  return {
    tool: TOOLS.includes(tool as Tool) ? (tool as Tool) : DEFAULTS.tool,
    fingerDraws: fingerDraws === true,
    scribbleTipSeen: scribbleTipSeen === true,
    debugOverlay: debugOverlay === true,
  };
}

interface InkDeviceState extends InkDeviceSettings {
  change(change: Partial<InkDeviceSettings>): void;
}

export const useInkDeviceStore = create<InkDeviceState>((set, get) => ({
  ...load(),
  change: (change) => {
    set(change);
    const { tool, fingerDraws, scribbleTipSeen, debugOverlay } = get();
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ tool, fingerDraws, scribbleTipSeen, debugOverlay }),
      );
    } catch {
      // Not saved; it still applies until the page is reloaded.
    }
  },
}));
