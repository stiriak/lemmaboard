/**
 * How the navigation looks (feature 16): rail or dropdown, tabs or tree, left or right.
 * Stored per device in the browser. "Use on all my devices" also saves a copy on the server
 * (in the user's settings) with the time it was saved; a device takes that copy when it is
 * newer than its own last change.
 */
import { z } from 'zod';
import { newPagePaperSchema } from './paper.ts';
import { penSettingsSchema } from './pen.ts';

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
    /** The default pen (Settings → Pen); every page opens with it. */
    pen: penSettingsSchema.optional(),
    /** Where new pages get their paper (Settings → Paper). Missing: from the notebook. */
    newPagePaper: newPagePaperSchema.optional(),
  })
  .loose();

export type UserSettings = z.infer<typeof userSettingsSchema>;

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
