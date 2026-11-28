/**
 * Picks one palette colour. Each choice shows its name next to the colour, so it never relies
 * on colour alone (spec feature 11). Works as a group of radio buttons (arrow keys move).
 */
import {
  PALETTE_COLOURS,
  PALETTE_LABELS,
  PEN_COLOURS,
  type PaletteColour,
} from '@lemmaboard/schema';
import { Check } from 'lucide-react';
import { useId } from 'react';
import styles from './ColourPicker.module.css';
import { inkStyle, paletteStyle } from './palette.ts';

interface ColourPickerProps {
  label?: string;
  value: PaletteColour;
  onChange(colour: PaletteColour): void;
  /** Pen colours: ink shades, black first. */
  ink?: boolean;
}

export function ColourPicker({
  label = 'Colour',
  value,
  onChange,
  ink = false,
}: ColourPickerProps) {
  const name = useId();
  return (
    <fieldset className={styles.fieldset}>
      <legend className={styles.legend}>{label}</legend>
      <div className={styles.grid}>
        {(ink ? PEN_COLOURS : PALETTE_COLOURS).map((colour) => (
          <label key={colour} className={styles.option}>
            <input
              type="radio"
              name={name}
              className="visually-hidden"
              checked={colour === value}
              onChange={() => onChange(colour)}
            />
            <span className={styles.swatch} style={ink ? inkStyle(colour) : paletteStyle(colour)}>
              {colour === value && <Check size={16} aria-hidden />}
            </span>
            {PALETTE_LABELS[colour]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
