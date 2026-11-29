/**
 * The tools' settings, saved with the user so they are the same on all devices (Phase 3b):
 * for pen, pencil and highlighter the colour slots (1–12, your choice and order), three width
 * slots and the colour and width in use; for the eraser its kind and size. Which tool is in use
 * stays per device.
 */
import { z } from 'zod';
import { MAX_STROKE_WIDTH_MM, MIN_STROKE_WIDTH_MM, type Stroke } from './elements.ts';
import { inkColourSchema, type InkColour } from './ink-colour.ts';
import { PALETTE_COLOURS, paletteColourSchema, type PaletteColour } from './palette.ts';

/** The tools that leave a stroke on the page. */
export type DrawingTool = Stroke['tool'];
// `Stroke['tool']` = the type of the `tool` field of a stroke: 'pen' | 'pencil' | 'highlighter'.

export const DRAWING_TOOLS: readonly DrawingTool[] = ['pen', 'pencil', 'highlighter'];

/** Pen colours in palette order, black first, as on paper. */
export const PEN_COLOURS: readonly PaletteColour[] = [
  'okabe:black',
  ...PALETTE_COLOURS.filter((colour) => colour !== 'okabe:black'),
];

export const MAX_COLOUR_SLOTS = 12;
export const WIDTH_SLOTS = 3;

/** The widths a slot may be set to, in mm. */
export const WIDTH_LIMITS: Readonly<Record<DrawingTool, { min: number; max: number }>> = {
  pen: { min: 0.1, max: 3 },
  pencil: { min: 0.1, max: 3 },
  highlighter: { min: 1, max: 10 },
};

/** Names of the three width slots, for buttons and screen readers. */
export const WIDTH_NAMES: Readonly<Record<DrawingTool, readonly [string, string, string]>> = {
  pen: ['Fine', 'Medium', 'Thick'],
  pencil: ['Fine', 'Medium', 'Thick'],
  highlighter: ['Narrow', 'Medium', 'Wide'],
};

function toolSlotsSchema(tool: DrawingTool) {
  const { min, max } = WIDTH_LIMITS[tool];
  return z.object({
    colours: z
      .array(inkColourSchema)
      .min(1)
      .max(MAX_COLOUR_SLOTS)
      .refine((colours) => new Set(colours).size === colours.length, 'A colour is there twice.'),
    widths: z.array(z.number().min(min).max(max)).length(WIDTH_SLOTS),
    /** The colour and width in use (may be ones no slot holds any more, after removing it). */
    colour: inkColourSchema,
    width: z.number().min(MIN_STROKE_WIDTH_MM).max(MAX_STROKE_WIDTH_MM),
  });
}

export type ToolSlots = z.infer<ReturnType<typeof toolSlotsSchema>>;

export const ERASER_SIZES = ['small', 'medium', 'large'] as const;

export const eraserSettingsSchema = z.object({
  /** Whole strokes, or only where it rubs. */
  mode: z.enum(['stroke', 'partial']),
  size: z.enum(ERASER_SIZES),
  /** Only highlighter strokes are erased (ink stays). */
  highlighterOnly: z.boolean(),
});

export type EraserSettings = z.infer<typeof eraserSettingsSchema>;

export const toolsSettingsSchema = z.object({
  pen: toolSlotsSchema('pen'),
  pencil: toolSlotsSchema('pencil'),
  highlighter: toolSlotsSchema('highlighter'),
  eraser: eraserSettingsSchema,
});

export type ToolsSettings = z.infer<typeof toolsSettingsSchema>;

const PEN_WIDTHS = [0.35, 0.6, 1];

/** The standard tools ("Back to the standard colours" uses their colour slots). */
export const STANDARD_TOOLS: ToolsSettings = {
  pen: { colours: [...PEN_COLOURS], widths: PEN_WIDTHS, colour: 'okabe:black', width: 0.6 },
  pencil: { colours: [...PEN_COLOURS], widths: PEN_WIDTHS, colour: 'okabe:black', width: 0.6 },
  highlighter: {
    colours: ['okabe:yellow', 'okabe:bluish-green', 'okabe:reddish-purple', 'okabe:sky-blue'],
    widths: [3, 5, 8],
    colour: 'okabe:yellow',
    width: 5,
  },
  eraser: { mode: 'stroke', size: 'medium', highlighterOnly: false },
};

/**
 * Stored tool settings, checked part by part: a broken part (say, the highlighter) falls back
 * to the standard and the others are kept.
 */
export function readToolsSettings(stored: unknown): ToolsSettings {
  const parts = (typeof stored === 'object' && stored !== null ? stored : {}) as Record<
    string,
    unknown
  >;
  const part = <K extends keyof ToolsSettings>(key: K): ToolsSettings[K] => {
    const parsed = toolsSettingsSchema.shape[key].safeParse(parts[key]);
    return (parsed.success ? parsed.data : STANDARD_TOOLS[key]) as ToolsSettings[K];
  };
  // `<K extends keyof ToolsSettings>` is a "generic": `part` works for each key, and TypeScript
  // knows that part('eraser') gives eraser settings and part('pen') gives pen slots.
  return {
    pen: part('pen'),
    pencil: part('pencil'),
    highlighter: part('highlighter'),
    eraser: part('eraser'),
  };
}

/** The width in use, also put into the width slot nearest to it (if no slot has it). */
export function withWidth(slots: ToolSlots, width: number): ToolSlots {
  if (slots.widths.includes(width)) return { ...slots, width };
  let nearest = 0;
  slots.widths.forEach((w, i) => {
    if (Math.abs(w - width) < Math.abs(slots.widths[nearest]! - width)) nearest = i;
  });
  const widths = slots.widths.map((w, i) => (i === nearest ? width : w));
  return { ...slots, widths: [...widths].sort((a, b) => a - b), width };
}

/** The colour in use, also added as a slot if no slot has it (and there is room). */
function withColour(slots: ToolSlots, colour: InkColour): ToolSlots {
  const colours =
    slots.colours.includes(colour) || slots.colours.length >= MAX_COLOUR_SLOTS
      ? slots.colours
      : [...slots.colours, colour];
  return { ...slots, colours, colour };
}

// ── Before step 5 of Phase 3b ──────────────────────────────────────────────

/** The old "default pen" setting (Menu → Pen), and a tool's colour and width kept per device. */
export const legacyPenSchema = z.object({
  colour: paletteColourSchema,
  width: z.number().min(MIN_STROKE_WIDTH_MM).max(MAX_STROKE_WIDTH_MM),
});

/**
 * The tools from what was saved before they were saved with the user: the old default pen
 * (on the server), and the colours, widths and eraser chosen on this device (in the browser;
 * newer, so they win). Anything missing or broken stays standard.
 */
export function toolsFromLegacy(saved: {
  defaultPen?: unknown;
  pen?: unknown;
  pencil?: unknown;
  highlighter?: unknown;
  eraser?: unknown;
}): ToolsSettings {
  const tools = structuredClone(STANDARD_TOOLS);
  const apply = (tool: DrawingTool, value: unknown) => {
    const parsed = legacyPenSchema.safeParse(value);
    if (!parsed.success) return;
    const { min, max } = WIDTH_LIMITS[tool];
    const width = Math.min(max, Math.max(min, parsed.data.width));
    tools[tool] = withWidth(withColour(tools[tool], parsed.data.colour), width);
  };
  apply('pen', saved.defaultPen);
  apply('pen', saved.pen);
  apply('pencil', saved.pencil);
  apply('highlighter', saved.highlighter);
  const eraser = eraserSettingsSchema.safeParse(saved.eraser);
  if (eraser.success) tools.eraser = eraser.data;
  return tools;
}
