/**
 * Ink settings that belong to this device, not the user: the tool in use, each drawing tool's
 * colour and width chosen in the toolbar (they stay when you switch pages), the eraser, "Draw with finger"
 * (a tablet without a pen wants it, a computer does not) and whether the Scribble tip was seen.
 * Saved in this browser, like the layout. (Phase 3b step 5 moves the pens' and the eraser's
 * settings to the user, so they are the same on all devices.)
 */
import { ERASER_SIZES_PX, type Eraser, type Tool } from '@lemmaboard/ink-engine';
import { toolPenSchema, type PenSettings } from '@lemmaboard/schema';
import { create } from 'zustand';

const STORAGE_KEY = 'lemmaboard.ink';

export const DEFAULT_ERASER: Eraser = { mode: 'stroke', size: 'medium', highlighterOnly: false };

interface InkDeviceSettings {
  tool: Tool;
  /** The pen chosen in the toolbar; null until one is chosen (then the default pen is used). */
  pen: PenSettings | null;
  /** Pencil and highlighter, each with its own colour and width; null = their standard. */
  pencil: PenSettings | null;
  highlighter: PenSettings | null;
  eraser: Eraser;
  fingerDraws: boolean;
  scribbleTipSeen: boolean;
}

const DEFAULTS: InkDeviceSettings = {
  tool: 'pen',
  pen: null,
  pencil: null,
  highlighter: null,
  eraser: DEFAULT_ERASER,
  fingerDraws: false,
  scribbleTipSeen: false,
};

/** What was saved, checked field by field: anything broken or missing gets its default. */
function load(): InkDeviceSettings {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    if (typeof saved !== 'object' || saved === null) return DEFAULTS;
    const { tool, pen, pencil, highlighter, eraser, fingerDraws, scribbleTipSeen } =
      saved as Partial<Record<keyof InkDeviceSettings, unknown>>;
    return {
      tool: TOOLS.includes(tool as Tool) ? (tool as Tool) : 'pen',
      pen: readPen(pen),
      pencil: readPen(pencil),
      highlighter: readPen(highlighter),
      eraser: readEraser(eraser),
      fingerDraws: fingerDraws === true,
      scribbleTipSeen: scribbleTipSeen === true,
    };
  } catch {
    return DEFAULTS; // storage blocked or broken
  }
}

const TOOLS: readonly Tool[] = ['pen', 'pencil', 'highlighter', 'eraser', 'lasso', 'laser'];

function readPen(value: unknown): PenSettings | null {
  const parsed = toolPenSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function readEraser(value: unknown): Eraser {
  if (typeof value !== 'object' || value === null) return DEFAULT_ERASER;
  const { mode, size, highlighterOnly } = value as Partial<Record<keyof Eraser, unknown>>;
  return {
    mode: mode === 'partial' ? 'partial' : 'stroke',
    size: typeof size === 'string' && size in ERASER_SIZES_PX ? (size as Eraser['size']) : 'medium',
    highlighterOnly: highlighterOnly === true,
  };
}

interface InkDeviceState extends InkDeviceSettings {
  change(change: Partial<InkDeviceSettings>): void;
}

export const useInkDeviceStore = create<InkDeviceState>((set, get) => ({
  ...load(),
  change: (change) => {
    set(change);
    const { tool, pen, pencil, highlighter, eraser, fingerDraws, scribbleTipSeen } = get();
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ tool, pen, pencil, highlighter, eraser, fingerDraws, scribbleTipSeen }),
      );
    } catch {
      // Not saved; it still applies until the page is reloaded.
    }
  },
}));
