/**
 * What a colour slot can become (the popover of ColourSlots): one of the 8 palette colours,
 * an own colour from the system colour picker, or nothing (Remove). Colours the tool has in
 * another slot already are greyed out: each colour is there once.
 */
import { normaliseHex } from '@lemmaboard/ink-engine';
import {
  PEN_COLOURS,
  paletteCssName,
  customColour,
  customHex,
  isCustomColour,
  type DrawingTool,
  type InkColour,
} from '@lemmaboard/schema';
import { Palette, Trash2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { highlighterSwatchStyle, inkColourLabel, inkSwatchStyle } from '../../shared/palette.ts';
import styles from './PenToolbar.module.css';

/**
 * What the own-colour picker starts with: the slot's own colour, or for a palette colour its
 * shade on light paper (from tokens.css); blue for a new slot.
 */
function startColour(current: InkColour | null): string {
  if (current && isCustomColour(current)) return customHex(current);
  const name = paletteCssName(current ?? 'okabe:blue');
  const token = getComputedStyle(document.documentElement).getPropertyValue(
    `--color-ink-on-light-${name}`,
  );
  return normaliseHex(token); // the tokens are hex colours (built CSS may shorten them)
}

interface ColourChoicesProps {
  tool: DrawingTool;
  tone: 'light' | 'dark';
  /** The slot's colour now, or null for a new slot. */
  current: InkColour | null;
  /** All the tool's slots (their colours are not offered again). */
  taken: readonly InkColour[];
  onPick(colour: InkColour): void;
  /** Missing when the slot cannot be removed (the last one, or a new slot). */
  onRemove?(): void;
}

export function ColourChoices(props: ColourChoicesProps) {
  const { tool, tone, current, taken, onPick, onRemove } = props;
  const swatch = (colour: InkColour) =>
    tool === 'highlighter' ? highlighterSwatchStyle(colour) : inkSwatchStyle(colour, tone);
  return (
    <div className={styles.choices}>
      <div className={styles.swatches} role="group" aria-label="Palette colours">
        {PEN_COLOURS.map((colour) => {
          const usedElsewhere = taken.includes(colour) && colour !== current;
          return (
            <button
              key={colour}
              type="button"
              className={styles.colour}
              style={swatch(colour)}
              aria-pressed={colour === current}
              disabled={usedElsewhere}
              aria-label={inkColourLabel(colour)}
              title={
                usedElsewhere ? `${inkColourLabel(colour)} (already there)` : inkColourLabel(colour)
              }
              onClick={() => onPick(colour)}
            />
          );
        })}
      </div>
      <OwnColour
        start={startColour(current)}
        onPick={(hex) => {
          const colour = customColour(hex);
          if (!taken.includes(colour) || colour === current) onPick(colour);
        }}
      />
      {onRemove && (
        <button type="button" className={styles.choice} onClick={onRemove}>
          <Trash2 size={16} aria-hidden />
          Remove this colour
        </button>
      )}
    </div>
  );
}

/**
 * The browser's own colour picker (the system one on the iPad). Its React `onChange` fires on
 * every move inside the picker; the native "change" event only when a colour is chosen, so
 * that one is used: one slot change, not fifty.
 */
function OwnColour(props: { start: string; onPick(hex: string): void }) {
  const input = useRef<HTMLInputElement>(null);
  const onPick = useRef(props.onPick);
  onPick.current = props.onPick;
  useEffect(() => {
    const element = input.current!;
    const changed = () => onPick.current(element.value);
    element.addEventListener('change', changed);
    return () => element.removeEventListener('change', changed);
  }, []);
  return (
    <label className={styles.choice}>
      <Palette size={16} aria-hidden />
      Own colour…
      <input
        ref={input}
        type="color"
        className={styles.picker}
        defaultValue={props.start}
        aria-label="Own colour"
      />
    </label>
  );
}
