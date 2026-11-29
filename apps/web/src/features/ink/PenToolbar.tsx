/**
 * The toolbar above the page: the tools (pen, pencil, highlighter, eraser, lasso, laser), the
 * chosen tool's options (colours and widths, the eraser's kind and size, or what to do with the
 * lasso's selection), undo/redo and (on touch screens) "Draw with finger".
 * Every button has a name for screen readers and a tooltip; colours are never told apart by
 * colour alone.
 */
import type { Eraser, Tool } from '@lemmaboard/ink-engine';
import type { DrawingTool, InkColour, ToolSlots } from '@lemmaboard/schema';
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
import { Button } from '../../shared/Button.tsx';
import { SHORTCUTS } from '../../shared/shortcuts.ts';
import { useMediaQuery } from '../../shared/useMediaQuery.ts';
import { ColourSlots } from './ColourSlots.tsx';
import { EraserOptions } from './EraserOptions.tsx';
import { useInkDeviceStore } from './inkDeviceStore.ts';
import { LassoActions, type LassoActionHandlers } from './LassoActions.tsx';
import styles from './PenToolbar.module.css';
import { WidthSlots } from './WidthSlots.tsx';

/** Colour slots in the toolbar's row; more go behind "More colours" (two rows on the iPad). */
const TOOLBAR_COLOURS = 8;

const TOOLS: { tool: Tool; label: string; Icon: LucideIcon }[] = [
  { tool: 'pen', label: 'Pen', Icon: PenIcon },
  { tool: 'pencil', label: 'Pencil', Icon: Pencil },
  { tool: 'highlighter', label: 'Highlighter', Icon: Highlighter },
  { tool: 'eraser', label: 'Eraser', Icon: EraserIcon },
  { tool: 'lasso', label: 'Lasso (select)', Icon: LassoSelect },
  { tool: 'laser', label: 'Laser pointer (not saved)', Icon: Laser },
];

/** The drawing tool whose colours and widths the toolbar shows, if any. */
function drawingTool(tool: Tool): DrawingTool | null {
  return tool === 'pen' || tool === 'pencil' || tool === 'highlighter' ? tool : null;
}

interface PenToolbarProps {
  tool: Tool;
  onToolChange(tool: Tool): void;
  eraser: Eraser;
  onEraserChange(eraser: Eraser): void;
  /** The chosen drawing tool's colour and width slots (null while the settings load). */
  slots: ToolSlots | null;
  onSlotsChange(slots: ToolSlots): void;
  /** Light or dark paper: the colour swatches show ink as it looks on this page. */
  tone: 'light' | 'dark';
  /** The app's light or dark mode (the width dots sit on the toolbar). */
  appTone: 'light' | 'dark';
  undo: { onUndo(): void; onRedo(): void; canUndo: boolean; canRedo: boolean };
  /** The lasso's selection: how many strokes, whether Paste has something, and the actions. */
  lasso: LassoActionHandlers & {
    selected: number;
    canPaste: boolean;
    colours: readonly InkColour[];
  };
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
      {drawingTool(tool) && props.slots && (
        <>
          <ColourSlots
            tool={drawingTool(tool)!}
            slots={props.slots}
            onChange={props.onSlotsChange}
            tone={tone}
            maxShown={TOOLBAR_COLOURS}
          />
          <WidthSlots
            tool={drawingTool(tool)!}
            slots={props.slots}
            onChange={props.onSlotsChange}
            tone={props.appTone}
          />
        </>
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
