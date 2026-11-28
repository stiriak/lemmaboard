/**
 * Pens: the widths offered in the toolbar, the colours in toolbar order, and the user's
 * default pen (Settings → Pen, stored with the user so it is the same on all devices).
 */
import { z } from 'zod';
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
