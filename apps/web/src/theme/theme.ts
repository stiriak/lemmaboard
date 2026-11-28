/**
 * Light/dark mode. The choice ("system", "light" or "dark") is stored in this browser
 * only (localStorage), because a tablet and a desktop often want different settings.
 * The page itself only ever sees the result: <html data-theme="light|dark">.
 */
import { useSyncExternalStore } from 'react';

export const THEME_CHOICES = ['system', 'light', 'dark'] as const;
// `(typeof X)[number]` means "any one item of the list X": here 'system' | 'light' | 'dark'.
export type ThemeChoice = (typeof THEME_CHOICES)[number];

const STORAGE_KEY = 'lemmaboard.theme'; // same key as public/theme-init.js
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();
// Used when the browser blocks localStorage (some private modes).
let unsavedChoice: ThemeChoice = 'system';

export function getThemeChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return THEME_CHOICES.find((choice) => choice === saved) ?? 'system';
  } catch {
    return unsavedChoice;
  }
}

function applyTheme(): void {
  const choice = getThemeChoice();
  const dark = choice === 'dark' || (choice === 'system' && systemDark.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  listeners.forEach((listener) => listener());
}

export function setThemeChoice(choice: ThemeChoice): void {
  unsavedChoice = choice;
  try {
    localStorage.setItem(STORAGE_KEY, choice);
  } catch {
    // Storage blocked: the choice still applies until the page is reloaded.
  }
  applyTheme();
}

// Follow the device when it switches between light and dark (e.g. at sunset).
systemDark.addEventListener('change', applyTheme);

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** For React components: the current choice, updated whenever it changes. */
export function useThemeChoice(): ThemeChoice {
  // useSyncExternalStore connects React to data that lives outside React (here: localStorage).
  return useSyncExternalStore(subscribe, getThemeChoice);
}

function appliedTheme(): 'light' | 'dark' {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

/**
 * For React components: the mode actually shown ("light" or "dark"), also when "system" is
 * chosen and the device switches. Drawings use it to pick their colours.
 */
export function useAppliedTheme(): 'light' | 'dark' {
  return useSyncExternalStore(subscribe, appliedTheme);
}
