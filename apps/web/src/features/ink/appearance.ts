/**
 * The colours the ink engine draws with, read from the tokens in tokens.css. The paper has its
 * own colour; lines and ink use the set for light or dark paper (so black ink shows light on
 * dark paper). Read again whenever the paper colour or the app's mode changes.
 */
import { readableInk, type Appearance } from '@lemmaboard/ink-engine';
import {
  customHex,
  isCustomColour,
  paletteCssName,
  type InkColour,
  type PaperColour,
} from '@lemmaboard/schema';

export function readAppearance(paper: PaperColour, tone: 'light' | 'dark'): Appearance {
  const styles = getComputedStyle(document.documentElement);
  const token = (name: string) => styles.getPropertyValue(`--color-${name}`).trim();
  const fill = paper === 'auto' ? (tone === 'dark' ? 'dark' : 'white') : paper;
  const paperColour = token(`paper-${fill}`);
  const ink = new Map<InkColour, string>();
  const highlighter = new Map<InkColour, string>();
  return {
    tone,
    inkColour: (colour) => {
      let value = ink.get(colour);
      if (value === undefined) {
        // An own colour in a shade readable on this very paper; palette colours have their own.
        value = isCustomColour(colour)
          ? readableInk(customHex(colour), paperColour)
          : token(`ink-on-${tone}-${paletteCssName(colour)}`);
        ink.set(colour, value);
      }
      return value;
    },
    highlighterColour: (colour) => {
      let value = highlighter.get(colour);
      if (value === undefined) {
        // See-through highlighting shows on every paper: own colours as they are.
        value = isCustomColour(colour)
          ? customHex(colour)
          : token(`highlighter-${paletteCssName(colour)}`);
        highlighter.set(colour, value);
      }
      return value;
    },
    // Dark paper needs a little more colour for the highlighting to show.
    highlighterOpacity: tone === 'dark' ? 0.45 : 0.35,
    laser: token('laser'),
    selection: token(`selection-on-${tone}`),
    paper: paperColour,
    pageBorder: token(`paper-${tone}-border`),
    lines: {
      fine: token(`paper-${tone}-line-fine`),
      normal: token(`paper-${tone}-line`),
      strong: token(`paper-${tone}-line-strong`),
      margin: token(`paper-${tone}-margin`),
    },
  };
}
