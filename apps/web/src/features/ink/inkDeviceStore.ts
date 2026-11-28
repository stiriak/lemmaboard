/**
 * Ink settings that belong to this device, not the user: "Draw with finger" (a tablet without
 * a pen wants it, a computer does not) and whether the Scribble tip was seen. Saved in this
 * browser, like the layout.
 */
import { create } from 'zustand';

const STORAGE_KEY = 'lemmaboard.ink';

interface InkDeviceSettings {
  fingerDraws: boolean;
  scribbleTipSeen: boolean;
}

function load(): InkDeviceSettings {
  const defaults = { fingerDraws: false, scribbleTipSeen: false };
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    if (typeof saved !== 'object' || saved === null) return defaults;
    const { fingerDraws, scribbleTipSeen } = saved as Partial<InkDeviceSettings>;
    return {
      fingerDraws: fingerDraws === true,
      scribbleTipSeen: scribbleTipSeen === true,
    };
  } catch {
    return defaults; // storage blocked or broken
  }
}

interface InkDeviceState extends InkDeviceSettings {
  change(change: Partial<InkDeviceSettings>): void;
}

export const useInkDeviceStore = create<InkDeviceState>((set, get) => ({
  ...load(),
  change: (change) => {
    set(change);
    const { fingerDraws, scribbleTipSeen } = get();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ fingerDraws, scribbleTipSeen }));
    } catch {
      // Not saved; it still applies until the page is reloaded.
    }
  },
}));
