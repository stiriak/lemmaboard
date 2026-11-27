/**
 * The layout of this device (rail/dropdown, tabs/tree, left/right, ...) and whether the panels
 * are hidden. Kept with Zustand: a small "store" that any component can read with
 * `useLayoutStore((state) => state.layout)` and that redraws only the components that use
 * the part that changed. Rejected: React context, which redraws every component below it.
 *
 * The layout is saved in this browser (localStorage), so each device keeps its own.
 */
import type { LayoutSettings, SharedLayout } from '@lemmaboard/schema';
import { create } from 'zustand';
import { changeLayout, parseDeviceLayout, type DeviceLayout } from './layout-logic.ts';

const STORAGE_KEY = 'lemmaboard.layout';

function hasFinePointer(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches;
}

function load(): DeviceLayout {
  try {
    return parseDeviceLayout(localStorage.getItem(STORAGE_KEY), hasFinePointer());
  } catch {
    // Storage can be blocked (e.g. some private windows): use the defaults.
    return parseDeviceLayout(null, hasFinePointer());
  }
}

function save(device: DeviceLayout) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(device));
  } catch {
    // Not saved; the layout still works until the page is reloaded.
  }
}

interface LayoutState extends DeviceLayout {
  /** All panels hidden for full-width writing (Ctrl+\). Not saved: every visit starts with panels. */
  panelsHidden: boolean;
  /** A change made on this device. */
  change(change: Partial<LayoutSettings>): void;
  /** Takes the layout saved by "Use on all my devices". */
  adoptShared(shared: SharedLayout): void;
  togglePanels(): void;
}

export const useLayoutStore = create<LayoutState>((set, get) => ({
  ...load(),
  panelsHidden: false,
  change: (change) => {
    const device = {
      layout: changeLayout(get().layout, change),
      changedAt: new Date().toISOString(),
    };
    save(device);
    set(device);
  },
  adoptShared: (shared) => {
    const device = { layout: shared.layout, changedAt: shared.savedAt };
    save(device);
    set(device);
  },
  togglePanels: () => set({ panelsHidden: !get().panelsHidden }),
}));
