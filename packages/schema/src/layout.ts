/**
 * How the navigation looks (feature 16): rail or dropdown, tabs or tree, left or right.
 * Stored per device in the browser. "Use on all my devices" also saves a copy on the server
 * (in the user's settings) with the time it was saved; a device takes that copy when it is
 * newer than its own last change.
 */
import { z } from 'zod';
import { newPagePaperSchema, upgradeNewPagePaper } from './paper.ts';
import { legacyPenSchema, readToolsSettings, toolsSettingsSchema } from './pen.ts';

export const layoutSettingsSchema = z.object({
  /** How notebooks are switched: a strip of tiles at the edge, or a dropdown button. */
  notebookSwitcher: z.enum(['rail', 'dropdown']),
  /** How sections and pages are shown: tabs along the top with a page list, or a tree. */
  sectionStyle: z.enum(['tabs', 'tree']),
  /** Which side the panels are on. */
  side: z.enum(['left', 'right']),
  /** The writing hand; also used by palm rejection (Phase 3b). */
  handedness: z.enum(['right', 'left']),
  /** Whether new notebooks appear on the rail. */
  newNotebooksOnRail: z.boolean(),
});

export type LayoutSettings = z.infer<typeof layoutSettingsSchema>;

/** The server's copy, saved by "Use on all my devices". */
export const sharedLayoutSchema = z.object({
  layout: layoutSettingsSchema,
  savedAt: z.iso.datetime(),
});

export type SharedLayout = z.infer<typeof sharedLayoutSchema>;

/**
 * The user's settings stored on the server. Every field is optional, so settings added
 * later do not break older ones. `.loose()` keeps fields this version does not know yet.
 */
export const userSettingsSchema = z
  .object({
    sharedLayout: sharedLayoutSchema.optional(),
    /** Pens, pencil, highlighter and eraser: slots and what is in use (Phase 3b). */
    tools: toolsSettingsSchema.optional(),
    /**
     * Before Phase 3b step 5: the default pen (Menu → Pen). Only read once, to make `tools`
     * (see toolsFromLegacy); saving `tools` removes it.
     */
    pen: legacyPenSchema.optional(),
    /** Where new pages get their paper (Settings → Paper). Missing: all from the notebook. */
    newPagePaper: newPagePaperSchema.optional(),
  })
  .loose();

export type UserSettings = z.infer<typeof userSettingsSchema>;

/** Brings stored settings up to date before they are checked with `userSettingsSchema`. */
export function upgradeUserSettings(stored: unknown): unknown {
  if (typeof stored !== 'object' || stored === null) return stored;
  const settings = stored as { newPagePaper?: unknown; tools?: unknown };
  return {
    ...settings,
    ...(settings.newPagePaper !== undefined && {
      newPagePaper: upgradeNewPagePaper(settings.newPagePaper),
    }),
    // A broken part of the tools falls back to the standard instead of losing all settings.
    ...(settings.tools !== undefined && { tools: readToolsSettings(settings.tools) }),
  };
}

/** The writing hand decides the default side: the panels go where the hand does not rest. */
export function defaultSide(handedness: LayoutSettings['handedness']): LayoutSettings['side'] {
  return handedness === 'right' ? 'left' : 'right';
}

/**
 * Defaults (spec: rail, left side, tree on desktop, tabs on tablets).
 * `hasFinePointer`: the device has a mouse or trackpad (CSS media query `(pointer: fine)`).
 */
export function defaultLayout(hasFinePointer: boolean): LayoutSettings {
  return {
    notebookSwitcher: 'rail',
    sectionStyle: hasFinePointer ? 'tree' : 'tabs',
    side: defaultSide('right'),
    handedness: 'right',
    newNotebooksOnRail: true,
  };
}
