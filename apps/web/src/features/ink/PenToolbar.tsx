/**
 * The toolbar above the page: the tools (pen, eraser), the chosen tool's options (colours and
 * widths, or the eraser's kind and size), undo/redo and (on touch screens) "Draw with finger".
 * Every button has a name for screen readers and a tooltip; colours are never told apart by
 * colour alone.
 */
import type { Eraser, Pen, Tool } from '@lemmaboard/ink-engine';
import { PALETTE_LABELS, PEN_COLOURS, PEN_WIDTHS } from '@lemmaboard/schema';
import { Eraser as EraserIcon, Hand, PenLine, Redo2, Undo2, type LucideIcon } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Button } from '../../shared/Button.tsx';
import { inkStyle } from '../../shared/palette.ts';
import { SHORTCUTS } from '../../shared/shortcuts.ts';
import { useMediaQuery } from '../../shared/useMediaQuery.ts';
import { EraserOptions } from './EraserOptions.tsx';
import { useInkDeviceStore } from './inkDeviceStore.ts';
import styles from './PenToolbar.module.css';

const TOOLS: { tool: Tool; label: string; Icon: LucideIcon }[] = [
  { tool: 'pen', label: 'Pen', Icon: PenLine },
  { tool: 'eraser', label: 'Eraser', Icon: EraserIcon },
];

interface PenToolbarProps {
  tool: Tool;
  onToolChange(tool: Tool): void;
  eraser: Eraser;
  onEraserChange(eraser: Eraser): void;
  pen: Pen;
  /** The default width from Settings → Pen, shown as an extra button if it is not a preset. */
  defaultWidth: number;
  onPenChange(pen: Pen): void;
  /** Light or dark paper: the colour swatches show ink as it looks on this page. */
  tone: 'light' | 'dark';
  undo: { onUndo(): void; onRedo(): void; canUndo: boolean; canRedo: boolean };
}

export function PenToolbar(props: PenToolbarProps) {
  const { tool, onToolChange, eraser, onEraserChange, undo } = props;
  const fingerDraws = useInkDeviceStore((state) => state.fingerDraws);
  const changeDevice = useInkDeviceStore((state) => state.change);
  // "Draw with finger" only matters on screens you can touch.
  const touchScreen = useMediaQuery('(any-pointer: coarse)');

  return (
    <>
      <div className={styles.group} role="group" aria-label="Tool">
        {TOOLS.map(({ tool: value, label, Icon }) => (
          <button
            key={value}
            type="button"
            className={styles.tool}
            aria-pressed={tool === value}
            aria-label={label}
            title={label}
            onClick={() => onToolChange(value)}
          >
            <Icon size={20} aria-hidden />
          </button>
        ))}
      </div>
      {tool === 'eraser' ? (
        <EraserOptions eraser={eraser} onChange={onEraserChange} />
      ) : (
        <PenOptions {...props} />
      )}
      <div className={styles.group}>
        <Button
          variant="plain"
          onClick={undo.onUndo}
          disabled={!undo.canUndo}
          aria-label={`Undo (${SHORTCUTS.undo.label})`}
          title={`Undo (${SHORTCUTS.undo.label})`}
        >
          <Undo2 size={18} aria-hidden />
        </Button>
        <Button
          variant="plain"
          onClick={undo.onRedo}
          disabled={!undo.canRedo}
          aria-label={`Redo (${SHORTCUTS.redo.label})`}
          title={`Redo (${SHORTCUTS.redo.label})`}
        >
          <Redo2 size={18} aria-hidden />
        </Button>
        {touchScreen && (
          // Only the icon, to keep the toolbar short on a tablet; the name is in the tooltip.
          <Button
            variant="plain"
            className={styles.toggle}
            aria-pressed={fingerDraws}
            aria-label="Draw with finger"
            onClick={() => changeDevice({ fingerDraws: !fingerDraws })}
            title="Draw with finger (for devices without a pen). Off: one finger scrolls."
          >
            <Hand size={18} aria-hidden />
          </Button>
        )}
      </div>
    </>
  );
}

/** The pen's colours and widths. */
function PenOptions({ pen, defaultWidth, onPenChange, tone }: PenToolbarProps) {
  const widths: { label: string; width: number }[] = [...PEN_WIDTHS];
  if (!widths.some((w) => w.width === defaultWidth)) {
    widths.push({ label: 'Your default', width: defaultWidth });
    widths.sort((a, b) => a.width - b.width);
  }
  return (
    <>
      <div className={styles.group} role="group" aria-label="Pen colour">
        {PEN_COLOURS.map((colour) => (
          <button
            key={colour}
            type="button"
            className={styles.colour}
            style={inkStyle(colour, tone)}
            aria-pressed={pen.colour === colour}
            aria-label={PALETTE_LABELS[colour]}
            title={PALETTE_LABELS[colour]}
            onClick={() => onPenChange({ ...pen, colour })}
          />
        ))}
      </div>
      <div className={styles.group} role="group" aria-label="Pen width">
        {widths.map(({ label, width }) => (
          <button
            key={width}
            type="button"
            className={styles.width}
            aria-pressed={pen.width === width}
            aria-label={`${label} (${width} mm)`}
            title={`${label} (${width} mm)`}
            onClick={() => onPenChange({ ...pen, width })}
          >
            <span
              className={styles.dot}
              style={
                {
                  '--dot': `${Math.round(3 + width * 9)}px`,
                  // The dot sits on the toolbar, not on the paper: its shade follows the app's
                  // light or dark mode (black ink on a dark toolbar would be invisible).
                  ...inkStyle(pen.colour),
                } as CSSProperties
              }
            />
          </button>
        ))}
      </div>
    </>
  );
}
