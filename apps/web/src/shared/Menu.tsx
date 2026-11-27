/**
 * Menus: a "⋯" button that opens a list of actions (Radix dropdown menu), and the same
 * actions on right-click or long-press (Radix context menu). Both work with keyboard,
 * mouse, pen and touch.
 */
import * as ContextMenu from '@radix-ui/react-context-menu';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { MoreHorizontal, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import styles from './Menu.module.css';

export interface MenuAction {
  label: string;
  icon: LucideIcon;
  onSelect(): void;
  /** Shown in the danger colour (e.g. "Delete"); the label must still say what it does. */
  danger?: boolean;
}

/** The "⋯" button with its menu. `label` names it for screen readers, e.g. "Notebook actions". */
export function ActionMenu({ label, actions }: { label: string; actions: MenuAction[] }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className={styles.trigger} aria-label={label}>
        <MoreHorizontal size={18} aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className={styles.content} align="end" sideOffset={4}>
          {actions.map((action) => (
            <DropdownMenu.Item
              key={action.label}
              className={`${styles.item} ${action.danger ? styles.danger : ''}`}
              onSelect={action.onSelect}
            >
              <action.icon size={16} aria-hidden />
              {action.label}
            </DropdownMenu.Item>
          ))}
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
  actions: MenuAction[];
  children: ReactNode;
}) {
  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger asChild>{children}</ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content className={styles.content}>
          {actions.map((action) => (
            <ContextMenu.Item
              key={action.label}
              className={`${styles.item} ${action.danger ? styles.danger : ''}`}
              onSelect={action.onSelect}
            >
              <action.icon size={16} aria-hidden />
              {action.label}
            </ContextMenu.Item>
          ))}
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}
