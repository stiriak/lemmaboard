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
  /** If given, Shift must be pressed (true) or not (false). Otherwise Shift does not matter. */
  shift?: boolean;
  /** Not while typing in a text field, where the browser's own shortcut is wanted (Ctrl+Z). */
  notWhileTyping?: boolean;
}

export const SHORTCUTS = {
  togglePanels: { key: '\\', ctrlOrCmd: true, label: 'Ctrl+\\' },
  quickSwitcher: { key: 'k', ctrlOrCmd: true, label: 'Ctrl+K' },
  // On a page, these replace the browser's own zoom (which would enlarge the whole app).
  zoomIn: { key: '=', ctrlOrCmd: true, label: 'Ctrl+=' },
  zoomInPlus: { key: '+', ctrlOrCmd: true, label: 'Ctrl++' },
  zoomOut: { key: '-', ctrlOrCmd: true, label: 'Ctrl+−' },
  resetZoom: { key: '0', ctrlOrCmd: true, label: 'Ctrl+0' },
  undo: { key: 'z', ctrlOrCmd: true, shift: false, notWhileTyping: true, label: 'Ctrl+Z' },
  redo: { key: 'z', ctrlOrCmd: true, shift: true, notWhileTyping: true, label: 'Ctrl+Shift+Z' },
  redoAlt: { key: 'y', ctrlOrCmd: true, notWhileTyping: true, label: 'Ctrl+Y' },
} satisfies Record<string, Shortcut>;
// `satisfies` checks that every entry is a Shortcut, but keeps the exact names as the type.

export function matchesShortcut(event: KeyboardEvent, shortcut: Shortcut): boolean {
  const modifier = event.ctrlKey || event.metaKey;
  if (shortcut.shift !== undefined && event.shiftKey !== shortcut.shift) return false;
  if (shortcut.notWhileTyping && isTyping(event.target)) return false;
  // Letters count with or without Shift/Caps Lock ("k" and "K").
  return event.key.toLowerCase() === shortcut.key && modifier === shortcut.ctrlOrCmd;
}

/** Whether a key press goes into a text field (then the page's shortcuts stay out of it). */
export function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement)
  );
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
