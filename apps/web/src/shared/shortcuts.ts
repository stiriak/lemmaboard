/**
 * Keyboard shortcuts, all in one list, so they can be made configurable later (Phase 4).
 * Shortcuts match the typed character, so they also work on other keyboard layouts
 * (e.g. on a German keyboard, "\" is AltGr+ß).
 */
import { useEffect } from 'react';

export interface Shortcut {
  /** The character typed, as in KeyboardEvent.key. */
  key: string;
  /** Ctrl on Windows/Linux, ⌘ on Mac (either is accepted). */
  ctrlOrCmd: boolean;
  /** How it is written in the UI. */
  label: string;
}

export const SHORTCUTS = {
  togglePanels: { key: '\\', ctrlOrCmd: true, label: 'Ctrl+\\' },
} satisfies Record<string, Shortcut>;
// `satisfies` checks that every entry is a Shortcut, but keeps the exact names as the type.

export function matchesShortcut(event: KeyboardEvent, shortcut: Shortcut): boolean {
  const modifier = event.ctrlKey || event.metaKey;
  return event.key === shortcut.key && modifier === shortcut.ctrlOrCmd;
}

/** Runs `action` whenever the shortcut is pressed, while the component is shown. */
export function useShortcut(shortcut: Shortcut, action: () => void) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!matchesShortcut(event, shortcut)) return;
      event.preventDefault();
      action();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shortcut, action]);
}
