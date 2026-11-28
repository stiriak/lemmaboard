/**
 * How wide the sections-and-pages panel is, per layout (tree panel, or page list next to tabs).
 * Saved in this browser: a tablet and a computer usually want different widths.
 */
import { create } from 'zustand';

const STORAGE_KEY = 'lemmaboard.panelWidths';

export type PanelKind = 'tree' | 'tabs';

/** In CSS pixels. The defaults match Sidebar.module.css and PageListPanel.module.css. */
export const DEFAULT_PANEL_WIDTH: Record<PanelKind, number> = { tree: 288, tabs: 240 };
export const MIN_PANEL_WIDTH = 180;
export const MAX_PANEL_WIDTH = 560;

export function clampPanelWidth(width: number): number {
  return Math.round(Math.min(MAX_PANEL_WIDTH, Math.max(MIN_PANEL_WIDTH, width)));
}

function load(): Partial<Record<PanelKind, number>> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    const widths: Partial<Record<PanelKind, number>> = {};
    for (const kind of ['tree', 'tabs'] as const) {
      const value = (saved as Record<string, unknown> | null)?.[kind];
      if (typeof value === 'number' && Number.isFinite(value))
        widths[kind] = clampPanelWidth(value);
    }
    return widths;
  } catch {
    return {}; // storage blocked or broken: the defaults
  }
}

interface PanelWidthState {
  widths: Partial<Record<PanelKind, number>>;
  /** A new width while dragging (not saved yet). */
  preview(kind: PanelKind, width: number): void;
  /** The width to keep (saved). `null` goes back to the default. */
  set(kind: PanelKind, width: number | null): void;
}

export const usePanelWidths = create<PanelWidthState>((set, get) => ({
  widths: load(),
  preview: (kind, width) => set({ widths: { ...get().widths, [kind]: clampPanelWidth(width) } }),
  set: (kind, width) => {
    const widths = { ...get().widths };
    if (width === null) delete widths[kind];
    else widths[kind] = clampPanelWidth(width);
    set({ widths });
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(widths));
    } catch {
      // Not saved; the width still applies until the page is reloaded.
    }
  },
}));
