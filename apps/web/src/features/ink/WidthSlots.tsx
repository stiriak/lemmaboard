/**
 * A drawing tool's three width slots, in the toolbar and in Menu → Pens. Tap a width to use
 * it; tap the width in use again (or right-click any) to set its size in mm, in a small popover
 * right there. In Menu → Pens (`editOnTap`) a tap opens the popover at once.
 */
import * as Popover from '@radix-ui/react-popover';
import {
  WIDTH_LIMITS,
  WIDTH_NAMES,
  type DrawingTool,
  type InkColour,
  type ToolSlots,
} from '@lemmaboard/schema';
import { useState, type CSSProperties } from 'react';
import { Button } from '../../shared/Button.tsx';
import { highlighterSwatchStyle, inkSwatchStyle } from '../../shared/palette.ts';
import styles from './PenToolbar.module.css';

interface WidthSlotsProps {
  tool: DrawingTool;
  slots: ToolSlots;
  onChange(slots: ToolSlots): void;
  /** The app's mode: the dots sit on the toolbar, not on the paper. */
  tone: 'light' | 'dark';
  editOnTap?: boolean;
}

const TOOL_NAMES: Readonly<Record<DrawingTool, string>> = {
  pen: 'Pen',
  pencil: 'Pencil',
  highlighter: 'Highlighter',
};

export function WidthSlots({ tool, slots, onChange, tone, editOnTap = false }: WidthSlotsProps) {
  const [editing, setEditing] = useState<number | null>(null);

  function setWidth(index: number, width: number) {
    const old = slots.widths[index]!;
    const widths = slots.widths.map((w, i) => (i === index ? width : w));
    onChange({ ...slots, widths, width: slots.width === old ? width : slots.width });
    setEditing(null);
  }

  return (
    <div className={styles.group} role="group" aria-label={`${TOOL_NAMES[tool]} widths`}>
      {slots.widths.map((width, index) => {
        const label = `${WIDTH_NAMES[tool][index]} (${width} mm)`;
        const chosen = !editOnTap && slots.width === width;
        return (
          <Popover.Root
            key={index}
            open={editing === index}
            onOpenChange={(open) => setEditing(open ? index : null)}
          >
            <Popover.Anchor asChild>
              <button
                type="button"
                className={styles.width}
                aria-pressed={chosen}
                aria-label={label}
                title={chosen ? `${label}: tap again to change` : label}
                onClick={() => {
                  if (editOnTap || chosen) setEditing(index);
                  else onChange({ ...slots, width });
                }}
                onContextMenu={(event) => {
                  event.preventDefault();
                  setEditing(index);
                }}
              >
                <WidthDot tool={tool} width={width} colour={slots.colour} tone={tone} />
              </button>
            </Popover.Anchor>
            <Popover.Portal>
              <Popover.Content className={styles.popover} align="start" sideOffset={4}>
                <WidthEditor
                  tool={tool}
                  name={WIDTH_NAMES[tool][index]!}
                  width={width}
                  onSave={(changed) => setWidth(index, changed)}
                />
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        );
      })}
    </div>
  );
}

/** A dot (pen, pencil) or bar (highlighter) as thick as the width, in the colour in use. */
function WidthDot(props: {
  tool: DrawingTool;
  width: number;
  colour: InkColour;
  tone: 'light' | 'dark';
}) {
  const marker = props.tool === 'highlighter';
  const size = Math.round(marker ? 4 + props.width * 2.5 : 3 + props.width * 9);
  return (
    <span
      className={marker ? styles.bar : styles.dot}
      style={
        {
          '--dot': `${Math.min(30, size)}px`,
          ...(marker
            ? highlighterSwatchStyle(props.colour)
            : inkSwatchStyle(props.colour, props.tone)),
        } as CSSProperties
      }
    />
  );
}

/** A number field in mm; saved with Enter or "Set", refused outside the tool's range. */
function WidthEditor(props: {
  tool: DrawingTool;
  name: string;
  width: number;
  onSave(width: number): void;
}) {
  const { min, max } = WIDTH_LIMITS[props.tool];
  const [text, setText] = useState(String(props.width));
  const value = Number(text.replace(',', '.'));
  const valid = text.trim() !== '' && Number.isFinite(value) && value >= min && value <= max;
  return (
    <form
      className={styles.widthForm}
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) props.onSave(Math.round(value * 100) / 100);
      }}
    >
      <label className={styles.widthLabel}>
        {props.name} width in mm
        <input
          className={styles.widthInput}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={props.tool === 'highlighter' ? 0.5 : 0.05}
          value={text}
          autoFocus
          aria-invalid={!valid}
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <span className={styles.hint}>
        {min} to {max} mm
      </span>
      <Button type="submit" disabled={!valid}>
        Set
      </Button>
    </form>
  );
}
