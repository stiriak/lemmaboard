/**
 * The colours the ink engine draws with, read from the tokens in tokens.css, so pages follow
 * light and dark mode like the rest of the app. Read again whenever the mode changes.
 */
import { paletteCssName, type PaletteColour } from '@lemmaboard/schema';
import type { Appearance } from '@lemmaboard/ink-engine';

export function readAppearance(): Appearance {
  const styles = getComputedStyle(document.documentElement);
  const token = (name: string) => styles.getPropertyValue(`--color-${name}`).trim();
  const ink = new Map<PaletteColour, string>();
  return {
    inkColour: (colour) => {
      let value = ink.get(colour);
      if (value === undefined) {
        value = token(`ink-${paletteCssName(colour)}`);
        ink.set(colour, value);
      }
      return value;
    },
    paper: token('paper'),
    pageBorder: token('paper-border'),
    lines: {
      fine: token('paper-line-fine'),
      normal: token('paper-line'),
      strong: token('paper-line-strong'),
      margin: token('paper-margin'),
    },
  };
}
