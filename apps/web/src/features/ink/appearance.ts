/**
 * The colours the ink engine draws with, read from the tokens in tokens.css. The paper has its
 * own colour; lines and ink use the set for light or dark paper (so black ink shows light on
 * dark paper). Read again whenever the paper colour or the app's mode changes.
 */
import type { Appearance } from '@lemmaboard/ink-engine';
import { paletteCssName, type PaletteColour, type PaperColour } from '@lemmaboard/schema';

export function readAppearance(paper: PaperColour, tone: 'light' | 'dark'): Appearance {
  const styles = getComputedStyle(document.documentElement);
  const token = (name: string) => styles.getPropertyValue(`--color-${name}`).trim();
  const fill = paper === 'auto' ? (tone === 'dark' ? 'dark' : 'white') : paper;
  const ink = new Map<PaletteColour, string>();
  const highlighter = new Map<PaletteColour, string>();
  return {
    tone,
    inkColour: (colour) => {
      let value = ink.get(colour);
      if (value === undefined) {
        value = token(`ink-on-${tone}-${paletteCssName(colour)}`);
        ink.set(colour, value);
      }
      return value;
    },
    highlighterColour: (colour) => {
      let value = highlighter.get(colour);
      if (value === undefined) {
        value = token(`highlighter-${paletteCssName(colour)}`);
        highlighter.set(colour, value);
      }
      return value;
    },
    // Dark paper needs a little more colour for the highlighting to show.
    highlighterOpacity: tone === 'dark' ? 0.45 : 0.35,
    laser: token('laser'),
    selection: token(`selection-on-${tone}`),
    paper: token(`paper-${fill}`),
    pageBorder: token(`paper-${tone}-border`),
    lines: {
      fine: token(`paper-${tone}-line-fine`),
      normal: token(`paper-${tone}-line`),
      strong: token(`paper-${tone}-line-strong`),
      margin: token(`paper-${tone}-margin`),
    },
  };
}
