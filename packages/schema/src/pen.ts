/**
 * Pens: the widths offered in the toolbar, the colours in toolbar order, and the user's
 * default pen (Settings → Pen, stored with the user so it is the same on all devices).
 * Pencil and highlighter have their own colours and widths (Phase 3b).
 */
import { z } from 'zod';
import { MAX_STROKE_WIDTH_MM, MIN_STROKE_WIDTH_MM, type Stroke } from './elements.ts';
import { PALETTE_COLOURS, paletteColourSchema, type PaletteColour } from './palette.ts';

/** The three widths in the pen toolbar, in mm. */
export const PEN_WIDTHS = [
  { label: 'Fine', width: 0.35 },
  { label: 'Medium', width: 0.6 },
  { label: 'Thick', width: 1.0 },
] as const;

/** The range a default width can be set to in Settings → Pen. */
export const MIN_PEN_WIDTH_MM = 0.1;
export const MAX_PEN_WIDTH_MM = 3;

/** Pen colours in toolbar order: black first, as on paper. */
export const PEN_COLOURS: readonly PaletteColour[] = [
  'okabe:black',
  ...PALETTE_COLOURS.filter((colour) => colour !== 'okabe:black'),
];

export const penSettingsSchema = z.object({
  colour: paletteColourSchema,
  width: z.number().min(MIN_PEN_WIDTH_MM).max(MAX_PEN_WIDTH_MM),
});

export type PenSettings = z.infer<typeof penSettingsSchema>;

export const DEFAULT_PEN: PenSettings = { colour: 'okabe:black', width: 0.6 };

/** The tools that leave a stroke on the page. */
export type DrawingTool = Stroke['tool'];
// `Stroke['tool']` = the type of the `tool` field of a stroke: 'pen' | 'pencil' | 'highlighter'.

export const DRAWING_TOOLS: readonly DrawingTool[] = ['pen', 'pencil', 'highlighter'];

/** The highlighter is wide: three widths of its own. */
export const HIGHLIGHTER_WIDTHS = [
  { label: 'Narrow', width: 3 },
  { label: 'Medium', width: 5 },
  { label: 'Wide', width: 8 },
] as const;

/** The widths each tool offers in the toolbar. */
export const TOOL_WIDTHS: Readonly<
  Record<DrawingTool, readonly { label: string; width: number }[]>
> = {
  pen: PEN_WIDTHS,
  pencil: PEN_WIDTHS,
  highlighter: HIGHLIGHTER_WIDTHS,
};

/** The colours each tool offers in the toolbar (Phase 3b step 5 lets you choose them). */
export const TOOL_COLOURS: Readonly<Record<DrawingTool, readonly PaletteColour[]>> = {
  pen: PEN_COLOURS,
  pencil: PEN_COLOURS,
  highlighter: ['okabe:yellow', 'okabe:bluish-green', 'okabe:reddish-purple', 'okabe:sky-blue'],
};

/** A tool's colour and width; any stroke width, so the highlighter fits too. */
export const toolPenSchema = z.object({
  colour: paletteColourSchema,
  width: z.number().min(MIN_STROKE_WIDTH_MM).max(MAX_STROKE_WIDTH_MM),
});

/** What each tool starts with (the pen: the user's default pen from Settings → Pen). */
export const DEFAULT_TOOL_PENS: Readonly<Record<DrawingTool, PenSettings>> = {
  pen: DEFAULT_PEN,
  pencil: { colour: 'okabe:black', width: 0.6 },
  highlighter: { colour: 'okabe:yellow', width: 5 },
};
