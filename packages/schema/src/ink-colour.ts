/**
 * The colour of ink: a palette name (`"okabe:blue"`), or one of your own colours
 * (`"custom:#1f6f8b"`, Phase 3b).
 *
 * Palette names keep their hand-made light and dark shades (tokens.css). An own colour is
 * stored exactly as picked; only on screen, where it would be too faint on the paper, a lighter
 * or darker shade is shown (see contrast.ts in the ink engine). Notebooks, sections and tags
 * keep palette colours only.
 */
import { z } from 'zod';
import { paletteColourSchema, type PaletteColour } from './palette.ts';

/**
 * An own colour: "custom:#" and six lower-case hex digits. `z.templateLiteral` builds the
 * TypeScript type `` `custom:#${string}` `` (a "template literal type": any text that starts
 * with "custom:#"); the regular expression adds the exact rule when checking.
 */
export const customColourSchema = z.templateLiteral([
  'custom:#',
  z.string().regex(/^[0-9a-f]{6}$/),
]);

export type CustomColour = z.infer<typeof customColourSchema>;

export const inkColourSchema = z.union([paletteColourSchema, customColourSchema]);

export type InkColour = PaletteColour | CustomColour;

export function isCustomColour(colour: InkColour): colour is CustomColour {
  // `colour is CustomColour`: when this returns true, TypeScript treats `colour` as a
  // CustomColour from then on (a "type guard").
  return colour.startsWith('custom:');
}

/** "#1f6f8b" from "custom:#1f6f8b". */
export function customHex(colour: CustomColour): string {
  return colour.slice('custom:'.length);
}

/** An own colour from a CSS hex colour such as "#1F6F8B" (what `<input type="color">` gives). */
export function customColour(hex: string): CustomColour {
  const value = `custom:${hex.toLowerCase()}`;
  return customColourSchema.parse(value);
}
