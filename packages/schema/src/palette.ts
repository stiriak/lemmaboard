/**
 * Colours for notebooks, sections and tags, from the Okabe–Ito palette (safe for the common
 * kinds of colour blindness).
 *
 * Only the *names* are stored (e.g. "okabe:blue"), never hex values. The web app turns a name
 * into a colour with the CSS variables in apps/web/src/theme/tokens.css, which hold a light
 * and a dark variant of each, so dark mode can show its own shade without changing any data.
 * The pen palette (Phase 3a) builds on the same names.
 */
import { z } from 'zod';

/** The palette in the order the colour picker shows it. */
export const PALETTE_COLOURS = [
  'okabe:blue',
  'okabe:sky-blue',
  'okabe:bluish-green',
  'okabe:yellow',
  'okabe:orange',
  'okabe:vermillion',
  'okabe:reddish-purple',
  'okabe:black',
] as const;
// `as const` keeps the exact texts as types ('okabe:blue' | ...), instead of just `string`.

export const paletteColourSchema = z.enum(PALETTE_COLOURS);

export type PaletteColour = z.infer<typeof paletteColourSchema>;

/** Labels for the colour picker. The UI shows the label next to the colour (never colour alone). */
export const PALETTE_LABELS: Readonly<Record<PaletteColour, string>> = {
  'okabe:blue': 'Blue',
  'okabe:sky-blue': 'Sky blue',
  'okabe:bluish-green': 'Green',
  'okabe:yellow': 'Yellow',
  'okabe:orange': 'Orange',
  'okabe:vermillion': 'Red',
  'okabe:reddish-purple': 'Purple',
  'okabe:black': 'Black',
};

/** The part after "okabe:", used for CSS variable names like `--color-palette-sky-blue`. */
export function paletteCssName(colour: PaletteColour): string {
  return colour.slice(colour.indexOf(':') + 1);
}
