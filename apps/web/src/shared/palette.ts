/**
 * Turns a stored palette colour name into CSS variables for a component, e.g. a notebook tile:
 *   <div style={paletteStyle(notebook.colour)}>   and in the CSS:   background: var(--swatch);
 * The colours themselves live only in theme/tokens.css (with light and dark variants).
 */
import { readableInk } from '@lemmaboard/ink-engine';
import {
  PALETTE_LABELS,
  customHex,
  isCustomColour,
  paletteCssName,
  type InkColour,
  type PaletteColour,
} from '@lemmaboard/schema';
import type { CSSProperties } from 'react';

export function paletteStyle(colour: PaletteColour): CSSProperties {
  const name = paletteCssName(colour);
  // CSS variables are not in React's list of style names, hence the cast.
  return {
    '--swatch': `var(--color-palette-${name})`,
    '--on-swatch': `var(--color-on-palette-${name})`,
  } as CSSProperties;
}

/**
 * Like `paletteStyle`, but with the pen ink shade of the colour: for light or dark paper, or
 * (without `tone`) for the app's mode. See --color-ink-* in tokens.css.
 */
export function inkStyle(colour: PaletteColour, tone?: 'light' | 'dark'): CSSProperties {
  const name = paletteCssName(colour);
  return {
    '--swatch': tone ? `var(--color-ink-on-${tone}-${name})` : `var(--color-ink-${name})`,
    '--on-swatch': 'var(--color-surface)',
  } as CSSProperties;
}

/** The paper colour of light or dark pages, read once from tokens.css (for own colours). */
const paperHex = new Map<'light' | 'dark', string>();
function paperFor(tone: 'light' | 'dark'): string {
  let value = paperHex.get(tone);
  if (value === undefined) {
    const token = tone === 'dark' ? '--color-paper-dark' : '--color-paper-white';
    value = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
    paperHex.set(tone, value);
  }
  return value;
}

/**
 * The swatch style of any ink colour on light or dark paper: palette colours as `inkStyle`;
 * an own colour in the shade it is drawn with there (readable at 3:1, see contrast.ts).
 * Own colours are the user's data, so they are the one place where a colour is not a token.
 */
export function inkSwatchStyle(colour: InkColour, tone: 'light' | 'dark'): CSSProperties {
  if (!isCustomColour(colour)) return inkStyle(colour, tone);
  return {
    '--swatch': readableInk(customHex(colour), paperFor(tone)),
    '--on-swatch': 'var(--color-surface)',
  } as CSSProperties;
}

/** A highlighter swatch: the bright palette colour, or the own colour as picked. */
export function highlighterSwatchStyle(colour: InkColour): CSSProperties {
  const swatch = isCustomColour(colour)
    ? customHex(colour)
    : `var(--color-highlighter-${paletteCssName(colour)})`;
  return { '--swatch': swatch } as CSSProperties;
}

/** The name of an ink colour, for buttons and screen readers (never colour alone). */
export function inkColourLabel(colour: InkColour): string {
  return isCustomColour(colour) ? `Own colour ${customHex(colour)}` : PALETTE_LABELS[colour];
}
