/**
 * The toolbar above the page: the tools (pen, pencil, highlighter, eraser, lasso, laser), the
 * chosen tool's options (colours and widths, the eraser's kind and size, or what to do with the
 * lasso's selection), undo/redo and (on touch screens) "Draw with finger".
 * Every button has a name for screen readers and a tooltip; colours are never told apart by
 * colour alone.
 */
import type { Eraser, Pen, Tool } from '@lemmaboard/ink-engine';
import {
  PALETTE_LABELS,
  TOOL_COLOURS,
  TOOL_WIDTHS,
  paletteCssName,
  type DrawingTool,
  type PaletteColour,
} from '@lemmaboard/schema';
import {
  Eraser as EraserIcon,
  Hand,
  Highlighter,
  Laser,
  LassoSelect,
  Pen as PenIcon,
  Pencil,
  Redo2,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import type { CSSProperties } from 'react';
import { Button } from '../../shared/Button.tsx';
import { inkStyle } from '../../shared/palette.ts';
import { SHORTCUTS } from '../../shared/shortcuts.ts';
import { useMediaQuery } from '../../shared/useMediaQuery.ts';
import { EraserOptions } from './EraserOptions.tsx';
import { LassoActions, type LassoActionHandlers } from './LassoActions.tsx';
import { useInkDeviceStore } from './inkDeviceStore.ts';
import styles from './PenToolbar.module.css';

const TOOLS: { tool: Tool; label: string; Icon: LucideIcon }[] = [
  { tool: 'pen', label: 'Pen', Icon: PenIcon },
  { tool: 'pencil', label: 'Pencil', Icon: Pencil },
  { tool: 'highlighter', label: 'Highlighter', Icon: Highlighter },
  { tool: 'eraser', label: 'Eraser', Icon: EraserIcon },
  { tool: 'lasso', label: 'Lasso (select)', Icon: LassoSelect },
  { tool: 'laser', label: 'Laser pointer (not saved)', Icon: Laser },
];

const TOOL_NAMES: Readonly<Record<DrawingTool, string>> = {
  pen: 'Pen',
  pencil: 'Pencil',
  highlighter: 'Highlighter',
};

/** The drawing tool whose colours and widths the toolbar shows, if any. */
function drawingTool(tool: Tool): DrawingTool | null {
  return tool === 'pen' || tool === 'pencil' || tool === 'highlighter' ? tool : null;
}

interface PenToolbarProps {
  tool: Tool;
  onToolChange(tool: Tool): void;
  eraser: Eraser;
  onEraserChange(eraser: Eraser): void;
  /** The colour and width of the chosen drawing tool (pen, pencil or highlighter). */
  pen: Pen;
  /** The default width from Menu → Pen, shown as an extra button if it is not a preset. */
  defaultWidth: number;
  onPenChange(pen: Pen): void;
  /** Light or dark paper: the colour swatches show ink as it looks on this page. */
  tone: 'light' | 'dark';
  undo: { onUndo(): void; onRedo(): void; canUndo: boolean; canRedo: boolean };
  /** The lasso's selection: how many strokes, whether Paste has something, and the actions. */
  lasso: LassoActionHandlers & { selected: number; canPaste: boolean };
}

export function PenToolbar(props: PenToolbarProps) {
  const { tool, onToolChange, eraser, onEraserChange, undo, lasso, tone } = props;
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
      {tool === 'eraser' && <EraserOptions eraser={eraser} onChange={onEraserChange} />}
      {tool === 'lasso' && <LassoActions {...lasso} tone={tone} />}
      {tool === 'laser' && <span className={styles.hint}>Shows, then fades. Not saved.</span>}
      {drawingTool(tool) && <PenOptions {...props} tool={drawingTool(tool)!} />}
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

/** The colours and widths of a drawing tool. */
function PenOptions(props: PenToolbarProps & { tool: DrawingTool }) {
  const { tool, pen, defaultWidth, onPenChange, tone } = props;
  const name = TOOL_NAMES[tool];
  const widths: { label: string; width: number }[] = [...TOOL_WIDTHS[tool]];
  if (tool === 'pen' && !widths.some((w) => w.width === defaultWidth)) {
    widths.push({ label: 'Your default', width: defaultWidth });
    widths.sort((a, b) => a.width - b.width);
  }
  const swatch = (colour: PaletteColour) =>
    tool === 'highlighter' ? highlighterStyle(colour) : inkStyle(colour, tone);
  return (
    <>
      <div className={styles.group} role="group" aria-label={`${name} colour`}>
        {TOOL_COLOURS[tool].map((colour) => (
          <button
            key={colour}
            type="button"
            className={styles.colour}
            style={swatch(colour)}
            aria-pressed={pen.colour === colour}
            aria-label={PALETTE_LABELS[colour]}
            title={PALETTE_LABELS[colour]}
            onClick={() => onPenChange({ ...pen, colour })}
          />
        ))}
      </div>
      <div className={styles.group} role="group" aria-label={`${name} width`}>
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
              className={tool === 'highlighter' ? styles.bar : styles.dot}
              style={
                {
                  // The highlighter's widths are much bigger: a bar of its own scale.
                  '--dot': `${Math.round(tool === 'highlighter' ? 4 + width * 2.5 : 3 + width * 9)}px`,
                  // The dot sits on the toolbar, not on the paper: its shade follows the app's
                  // light or dark mode (black ink on a dark toolbar would be invisible).
                  ...swatch(pen.colour),
                  ...(tool === 'highlighter' ? {} : inkStyle(pen.colour)),
                } as CSSProperties
              }
            />
          </button>
        ))}
      </div>
    </>
  );
}

/** A highlighter swatch: its bright colour (tokens.css). */
function highlighterStyle(colour: PaletteColour): CSSProperties {
  return { '--swatch': `var(--color-highlighter-${paletteCssName(colour)})` } as CSSProperties;
}
