/**
 * Menus: a "⋯" button that opens a list of actions (Radix dropdown menu), and the same
 * actions on right-click or long-press (Radix context menu). Both work with keyboard,
 * mouse, pen and touch.
 */
import * as ContextMenu from '@radix-ui/react-context-menu';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { PALETTE_COLOURS, PALETTE_LABELS, type PaletteColour } from '@lemmaboard/schema';
import { Check, ChevronRight, MoreHorizontal, Palette, type LucideIcon } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import styles from './Menu.module.css';
import { paletteStyle } from './palette.ts';

export interface MenuAction {
  label: string;
  icon: LucideIcon;
  onSelect(): void;
  /** Shown in the danger colour (e.g. "Delete"); the label must still say what it does. */
  danger?: boolean;
}

/** A "Colour" entry that opens the palette as a submenu. */
export interface ColourMenuEntry {
  colour: PaletteColour;
  onColour(colour: PaletteColour): void;
}

export type MenuEntry = MenuAction | ColourMenuEntry;

function isColourEntry(entry: MenuEntry): entry is ColourMenuEntry {
  return 'onColour' in entry;
}

// Dropdown and context menus have the same parts under the same names, so one function can
// draw the entries for both. `typeof DropdownMenu` is the shape of that set of parts.
type Parts = Pick<
  typeof DropdownMenu,
  | 'Item'
  | 'Sub'
  | 'SubTrigger'
  | 'SubContent'
  | 'RadioGroup'
  | 'RadioItem'
  | 'ItemIndicator'
  | 'Portal'
>;

function entries(parts: Parts, list: MenuEntry[], onPicked: () => void) {
  return list.map((entry) => {
    if (isColourEntry(entry)) {
      return (
        <parts.Sub key="colour">
          <parts.SubTrigger className={styles.item}>
            <Palette size={16} aria-hidden />
            Colour
            <ChevronRight className={styles.end} size={16} aria-hidden />
          </parts.SubTrigger>
          <parts.Portal>
            <parts.SubContent className={styles.content} sideOffset={2}>
              <parts.RadioGroup
                value={entry.colour}
                onValueChange={(value) => {
                  onPicked();
                  entry.onColour(value as PaletteColour);
                }}
              >
                {PALETTE_COLOURS.map((colour) => (
                  <parts.RadioItem key={colour} value={colour} className={styles.item}>
                    <span className={styles.swatch} style={paletteStyle(colour)} aria-hidden />
                    {PALETTE_LABELS[colour]}
                    <parts.ItemIndicator className={styles.end}>
                      <Check size={16} aria-hidden />
                    </parts.ItemIndicator>
                  </parts.RadioItem>
                ))}
              </parts.RadioGroup>
            </parts.SubContent>
          </parts.Portal>
        </parts.Sub>
      );
    }
    return (
      <parts.Item
        key={entry.label}
        className={`${styles.item} ${entry.danger ? styles.danger : ''}`}
        onSelect={() => {
          onPicked();
          entry.onSelect();
        }}
      >
        <entry.icon size={16} aria-hidden />
        {entry.label}
      </parts.Item>
    );
  });
}

/**
 * When the menu closes, Radix puts the keyboard focus back on the button that opened it.
 * After choosing an entry we skip that: the entry may have opened a dialog or a text field
 * (Rename), which must keep the focus. Closing with Escape still returns to the button.
 */
function useSkipFocusAfterPick() {
  const picked = useRef(false);
  return {
    onPicked: () => {
      picked.current = true;
    },
    onCloseAutoFocus: (event: Event) => {
      if (picked.current) event.preventDefault();
      picked.current = false;
    },
  };
}

/** The "⋯" button with its menu. `label` names it for screen readers, e.g. "Notebook actions". */
export function ActionMenu({ label, actions }: { label: string; actions: MenuEntry[] }) {
  const focus = useSkipFocusAfterPick();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className={styles.trigger} aria-label={label}>
        <MoreHorizontal size={18} aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          className={styles.content}
          align="end"
          sideOffset={4}
          onCloseAutoFocus={focus.onCloseAutoFocus}
        >
          {entries(DropdownMenu, actions, focus.onPicked)}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Wraps something so right-click (or long-press on a tablet) opens the actions. */
export function ContextActions({
  actions,
  children,
}: {
  actions: MenuEntry[];
  children: ReactNode;
}) {
  const focus = useSkipFocusAfterPick();
  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger asChild>{children}</ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content className={styles.content} onCloseAutoFocus={focus.onCloseAutoFocus}>
          {entries(ContextMenu, actions, focus.onPicked)}
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}
