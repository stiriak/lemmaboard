/**
 * A drawing tool's colour slots (GoodNotes-like), in the toolbar and in Menu → Pens:
 * - tap a colour to use it; tap the colour in use again (or right-click any) to change it:
 *   a small popover right there with the palette colours, "Own colour…" and Remove;
 * - "+" adds a slot (1 to 12); drag a colour to move it (mouse: press and move; finger or
 *   pen: hold a moment, then move; keyboard: Space, arrows, Space).
 * In Menu → Pens (`editOnTap`) a tap opens the popover at once: there is nothing to draw with.
 *
 * The toolbar shows at most `maxShown` slots; more go behind a "More colours" button (with "+"
 * there too). With 12 colours, the toolbar grew a third row on the iPad and the page jumped
 * when switching tools.
 */
import { DndContext, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, horizontalListSortingStrategy } from '@dnd-kit/sortable';
import * as Popover from '@radix-ui/react-popover';
import {
  MAX_COLOUR_SLOTS,
  type DrawingTool,
  type InkColour,
  type ToolSlots,
} from '@lemmaboard/schema';
import { Plus } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { announcements, useDragSensors, useSortableItem } from '../../shared/dnd.ts';
import { highlighterSwatchStyle, inkColourLabel, inkSwatchStyle } from '../../shared/palette.ts';
import { ColourChoices } from './ColourChoices.tsx';
import styles from './PenToolbar.module.css';

const TOOL_NAMES: Readonly<Record<DrawingTool, string>> = {
  pen: 'Pen',
  pencil: 'Pencil',
  highlighter: 'Highlighter',
};

interface ColourSlotsProps {
  tool: DrawingTool;
  slots: ToolSlots;
  onChange(slots: ToolSlots): void;
  /** Light or dark paper: swatches show ink as it looks there. */
  tone: 'light' | 'dark';
  editOnTap?: boolean;
  /** At most this many slots in a row; the rest behind "More colours". */
  maxShown?: number;
}

export function ColourSlots(props: ColourSlotsProps) {
  const { tool, slots, onChange, tone, editOnTap = false, maxShown = MAX_COLOUR_SLOTS } = props;
  // Which slot's popover is open: its colour, 'new' for "+", or none.
  const [editing, setEditing] = useState<InkColour | 'new' | null>(null);
  const shown = slots.colours.slice(0, maxShown);
  const more = slots.colours.slice(maxShown);
  const sensors = useDragSensors();
  const swatch = (colour: InkColour) =>
    tool === 'highlighter' ? highlighterSwatchStyle(colour) : inkSwatchStyle(colour, tone);

  function reorder({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const from = slots.colours.indexOf(active.id as InkColour);
    const to = slots.colours.indexOf(over.id as InkColour);
    onChange({ ...slots, colours: arrayMove(slots.colours, from, to) });
  }

  function replace(old: InkColour, colour: InkColour) {
    const colours = slots.colours.map((c) => (c === old ? colour : c));
    onChange({ ...slots, colours, colour: slots.colour === old ? colour : slots.colour });
    setEditing(null);
  }

  function remove(old: InkColour) {
    const index = slots.colours.indexOf(old);
    const colours = slots.colours.filter((c) => c !== old);
    // Removing the colour in use: its neighbour is used instead.
    const colour =
      slots.colour === old ? colours[Math.min(index, colours.length - 1)]! : slots.colour;
    onChange({ ...slots, colours, colour });
    setEditing(null);
  }

  function add(colour: InkColour) {
    onChange({ ...slots, colours: [...slots.colours, colour], colour });
    setEditing(null);
  }

  return (
    <DndContext
      sensors={sensors}
      onDragEnd={reorder}
      accessibility={{ announcements: announcements((id) => inkColourLabel(id as InkColour)) }}
    >
      <SortableContext items={shown} strategy={horizontalListSortingStrategy}>
        <div className={styles.group} role="group" aria-label={`${TOOL_NAMES[tool]} colours`}>
          {shown.map((colour) => (
            <ColourSlot
              key={colour}
              colour={colour}
              style={swatch(colour)}
              chosen={!editOnTap && slots.colour === colour}
              open={editing === colour}
              onOpenChange={(open) => setEditing(open ? colour : null)}
              onTap={() => {
                if (editOnTap || slots.colour === colour) setEditing(colour);
                else onChange({ ...slots, colour });
              }}
            >
              <ColourChoices
                tool={tool}
                tone={tone}
                current={colour}
                taken={slots.colours}
                onPick={(picked) => replace(colour, picked)}
                onRemove={slots.colours.length > 1 ? () => remove(colour) : undefined}
              />
            </ColourSlot>
          ))}
          {more.length > 0 && (
            <MoreColours
              tool={tool}
              colours={more}
              slots={slots}
              tone={tone}
              swatch={swatch}
              onSelect={(colour) => onChange({ ...slots, colour })}
              onReplace={replace}
              onRemove={remove}
              onAdd={add}
            />
          )}
          {more.length === 0 && slots.colours.length < MAX_COLOUR_SLOTS && (
            <Popover.Root
              open={editing === 'new'}
              onOpenChange={(open) => setEditing(open ? 'new' : null)}
            >
              <Popover.Trigger
                className={styles.add}
                aria-label={`Add a ${TOOL_NAMES[tool].toLowerCase()} colour`}
                title="Add a colour"
              >
                <Plus size={18} aria-hidden />
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content className={styles.popover} align="start" sideOffset={4}>
                  <ColourChoices
                    tool={tool}
                    tone={tone}
                    current={null}
                    taken={slots.colours}
                    onPick={add}
                  />
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          )}
        </div>
      </SortableContext>
    </DndContext>
  );
}

function ColourSlot(props: {
  colour: InkColour;
  style: CSSProperties;
  chosen: boolean;
  open: boolean;
  onOpenChange(open: boolean): void;
  onTap(): void;
  children: React.ReactNode;
}) {
  const label = inkColourLabel(props.colour);
  const drag = useSortableItem(props.colour, label);
  return (
    <Popover.Root open={props.open} onOpenChange={props.onOpenChange}>
      <Popover.Anchor asChild>
        <button
          type="button"
          {...drag.props}
          style={{ ...props.style, ...drag.style }}
          className={styles.colour}
          aria-pressed={props.chosen}
          aria-label={label}
          title={props.chosen ? `${label}: tap again to change` : label}
          onClick={props.onTap}
          onContextMenu={(event) => {
            event.preventDefault();
            props.onOpenChange(true);
          }}
        />
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content className={styles.popover} align="start" sideOffset={4}>
          {props.children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/**
 * "More colours": the slots beyond the toolbar's row, in a popover. Tap one to use it; tap the
 * one in use again to change it (the popover then shows its choices); "+" adds one.
 */
function MoreColours(props: {
  tool: DrawingTool;
  colours: readonly InkColour[];
  slots: ToolSlots;
  tone: 'light' | 'dark';
  swatch(colour: InkColour): CSSProperties;
  onSelect(colour: InkColour): void;
  onReplace(old: InkColour, colour: InkColour): void;
  onRemove(old: InkColour): void;
  onAdd(colour: InkColour): void;
}) {
  const { colours, slots } = props;
  const [open, setOpen] = useState(false);
  // In the popover: the list, or the choices for one slot ('new' for "+").
  const [editing, setEditing] = useState<InkColour | 'new' | null>(null);
  const chosenHere = colours.includes(slots.colour);
  const close = () => {
    setOpen(false);
    setEditing(null);
  };
  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setEditing(null);
      }}
    >
      <Popover.Trigger
        className={chosenHere ? styles.colour : styles.add}
        style={chosenHere ? props.swatch(slots.colour) : undefined}
        aria-pressed={chosenHere}
        aria-label={`More colours (${colours.length})`}
        title={
          chosenHere ? `More colours; in use: ${inkColourLabel(slots.colour)}` : 'More colours'
        }
      >
        {!chosenHere && <span className={styles.moreCount}>+{colours.length}</span>}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className={styles.popover} align="end" sideOffset={4}>
          {editing === null ? (
            <div className={styles.swatches} role="group" aria-label="More colours">
              {colours.map((colour) => (
                <button
                  key={colour}
                  type="button"
                  className={styles.colour}
                  style={props.swatch(colour)}
                  aria-pressed={slots.colour === colour}
                  aria-label={inkColourLabel(colour)}
                  title={inkColourLabel(colour)}
                  onClick={() => {
                    if (slots.colour === colour) setEditing(colour);
                    else {
                      props.onSelect(colour);
                      close();
                    }
                  }}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    setEditing(colour);
                  }}
                />
              ))}
              {slots.colours.length < MAX_COLOUR_SLOTS && (
                <button
                  type="button"
                  className={styles.add}
                  aria-label={`Add a ${TOOL_NAMES[props.tool].toLowerCase()} colour`}
                  title="Add a colour"
                  onClick={() => setEditing('new')}
                >
                  <Plus size={18} aria-hidden />
                </button>
              )}
            </div>
          ) : (
            <ColourChoices
              tool={props.tool}
              tone={props.tone}
              current={editing === 'new' ? null : editing}
              taken={slots.colours}
              onPick={(picked) => {
                if (editing === 'new') props.onAdd(picked);
                else props.onReplace(editing, picked);
                close();
              }}
              onRemove={
                editing !== 'new' && slots.colours.length > 1
                  ? () => {
                      props.onRemove(editing);
                      close();
                    }
                  : undefined
              }
            />
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
