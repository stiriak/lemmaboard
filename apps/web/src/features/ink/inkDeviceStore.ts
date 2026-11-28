/**
 * Ink settings that belong to this device, not the user: the pen in use (colour and width chosen
 * in the toolbar; it stays when you switch pages), "Draw with finger" (a tablet without a pen
 * wants it, a computer does not) and whether the Scribble tip was seen. Saved in this browser,
 * like the layout.
 */
import { penSettingsSchema, type PenSettings } from '@lemmaboard/schema';
import { create } from 'zustand';

const STORAGE_KEY = 'lemmaboard.ink';

interface InkDeviceSettings {
  /** The pen chosen in the toolbar; null until one is chosen (then the default pen is used). */
  pen: PenSettings | null;
  fingerDraws: boolean;
  scribbleTipSeen: boolean;
}

function load(): InkDeviceSettings {
  const defaults = { pen: null, fingerDraws: false, scribbleTipSeen: false };
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    if (typeof saved !== 'object' || saved === null) return defaults;
    const { pen, fingerDraws, scribbleTipSeen } = saved as Partial<InkDeviceSettings>;
    const parsedPen = penSettingsSchema.safeParse(pen);
    return {
      pen: parsedPen.success ? parsedPen.data : null,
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
    const { pen, fingerDraws, scribbleTipSeen } = get();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ pen, fingerDraws, scribbleTipSeen }));
    } catch {
      // Not saved; it still applies until the page is reloaded.
    }
  },
}));
