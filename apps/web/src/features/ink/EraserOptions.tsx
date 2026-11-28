/**
 * The eraser's options in the toolbar (shown instead of colours and widths while the eraser is
 * chosen): whole strokes or only where it rubs, the size, and "Highlighter only".
 */
import {
  ERASER_SIZES_PX,
  type Eraser,
  type EraserMode,
  type EraserSize,
} from '@lemmaboard/ink-engine';
import type { CSSProperties } from 'react';
import styles from './PenToolbar.module.css';

const MODES: { mode: EraserMode; label: string; title: string }[] = [
  { mode: 'stroke', label: 'Whole strokes', title: 'Every stroke you touch disappears completely' },
  { mode: 'partial', label: 'Partial', title: 'Erases only where you rub, like a real eraser' },
];

const SIZES: { size: EraserSize; label: string }[] = [
  { size: 'small', label: 'Small eraser' },
  { size: 'medium', label: 'Medium eraser' },
  { size: 'large', label: 'Large eraser' },
];

export function EraserOptions(props: { eraser: Eraser; onChange(eraser: Eraser): void }) {
  const { eraser, onChange } = props;
  return (
    <>
      <div className={styles.group} role="group" aria-label="Eraser kind">
        {MODES.map(({ mode, label, title }) => (
          <button
            key={mode}
            type="button"
            className={styles.segment}
            aria-pressed={eraser.mode === mode}
            title={title}
            onClick={() => onChange({ ...eraser, mode })}
          >
            {label}
          </button>
        ))}
      </div>
      <div className={styles.group} role="group" aria-label="Eraser size">
        {SIZES.map(({ size, label }) => (
          <button
            key={size}
            type="button"
            className={styles.width}
            aria-pressed={eraser.size === size}
            aria-label={label}
            title={label}
            onClick={() => onChange({ ...eraser, size })}
          >
            <span
              className={styles.ring}
              // The ring grows with the eraser, but stays inside the 44 px button.
              style={
                { '--ring': `${Math.min(30, 6 + ERASER_SIZES_PX[size] / 2)}px` } as CSSProperties
              }
            />
          </button>
        ))}
      </div>
      <label className={styles.check} title="Erase highlighting and leave the ink alone">
        <input
          type="checkbox"
          checked={eraser.highlighterOnly}
          onChange={(event) => onChange({ ...eraser, highlighterOnly: event.target.checked })}
        />
        Highlighter only
      </label>
    </>
  );
}
