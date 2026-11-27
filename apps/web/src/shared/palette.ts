/**
 * Turns a stored palette colour name into CSS variables for a component, e.g. a notebook tile:
 *   <div style={paletteStyle(notebook.colour)}>   and in the CSS:   background: var(--swatch);
 * The colours themselves live only in theme/tokens.css (with light and dark variants).
 */
import { paletteCssName, type PaletteColour } from '@lemmaboard/schema';
import type { CSSProperties } from 'react';

export function paletteStyle(colour: PaletteColour): CSSProperties {
  const name = paletteCssName(colour);
  // CSS variables are not in React's list of style names, hence the cast.
  return {
    '--swatch': `var(--color-palette-${name})`,
    '--on-swatch': `var(--color-on-palette-${name})`,
  } as CSSProperties;
}
