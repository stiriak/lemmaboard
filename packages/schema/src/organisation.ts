/**
 * Notebooks, sections, pages and tags as the API sends and receives them.
 * Shared, so the browser and the server check the same rules.
 *
 * IDs and sort keys are made by the browser (so new things can be created offline later);
 * the server checks them and refuses an ID that already exists.
 */
import { z } from 'zod';
import { idSchema } from './ids.ts';
import { pageContentSchema } from './page-content.ts';
import { paletteColourSchema } from './palette.ts';
import { paperColourSchema, paperSizeSchema, paperTemplateSchema } from './paper.ts';
import { railLabelSchema } from './rail-label.ts';
import { sortKeySchema } from './sort-keys.ts';

export const notebookNameSchema = z.string().trim().min(1, 'is required').max(200);
export const sectionNameSchema = z.string().trim().min(1, 'is required').max(200);
/** Page titles may be empty; the app then shows "Untitled page". */
export const pageTitleSchema = z.string().trim().max(300);
export const tagNameSchema = z.string().trim().min(1, 'is required').max(60);

/** Dates travel as ISO texts, e.g. "2026-11-27T10:15:00.000Z". */
const isoDate = z.iso.datetime();

// ── What the server sends ────────────────────────────────────────────────────

export const notebookSchema = z.object({
  id: idSchema,
  name: z.string(),
  colour: paletteColourSchema,
  defaultTemplate: paperTemplateSchema,
  defaultSize: paperSizeSchema,
  defaultPaperColour: paperColourSchema,
  sortKey: sortKeySchema,
  archivedAt: isoDate.nullable(),
  // The user's own choices for this notebook (see notebook_user_prefs):
  /** The label the user typed, or null to use makeRailLabel(name). */
  railLabel: railLabelSchema.nullable(),
  showOnRail: z.boolean(),
  pinned: z.boolean(),
  lastPageId: idSchema.nullable(),
  lastOpenedAt: isoDate.nullable(),
});

export const sectionSchema = z.object({
  id: idSchema,
  notebookId: idSchema,
  name: z.string(),
  colour: paletteColourSchema,
  sortKey: sortKeySchema,
});

export const pageSummarySchema = z.object({
  id: idSchema,
  sectionId: idSchema,
  title: z.string(),
  template: paperTemplateSchema,
  size: paperSizeSchema,
  paperColour: paperColourSchema,
  sortKey: sortKeySchema,
  tagIds: z.array(idSchema),
  favourite: z.boolean(),
  lastOpenedAt: isoDate.nullable(),
  updatedAt: isoDate,
});

export const tagSchema = z.object({
  id: idSchema,
  name: z.string(),
  colour: paletteColourSchema,
});

/**
 * Everything for the navigation in one answer: all notebooks (archived ones too), their
 * sections and page titles, and the tags. No page content. Things in the trash are left out.
 */
export const treeSchema = z.object({
  notebooks: z.array(notebookSchema),
  sections: z.array(sectionSchema),
  pages: z.array(pageSummarySchema),
  tags: z.array(tagSchema),
});

export type Notebook = z.infer<typeof notebookSchema>;
export type Section = z.infer<typeof sectionSchema>;
export type PageSummary = z.infer<typeof pageSummarySchema>;
export type Tag = z.infer<typeof tagSchema>;
export type Tree = z.infer<typeof treeSchema>;

// ── What the browser sends ───────────────────────────────────────────────────

export const createNotebookSchema = z.object({
  id: idSchema,
  name: notebookNameSchema,
  colour: paletteColourSchema,
  sortKey: sortKeySchema,
  defaultTemplate: paperTemplateSchema.optional(),
  defaultSize: paperSizeSchema.optional(),
  defaultPaperColour: paperColourSchema.optional(),
  /** Whether it appears on the rail (the device setting "new notebooks on the rail"). */
  showOnRail: z.boolean().optional(),
});

/** Only the fields that change are sent. `archived: true` archives, `false` brings it back. */
export const updateNotebookSchema = z.object({
  name: notebookNameSchema.optional(),
  colour: paletteColourSchema.optional(),
  sortKey: sortKeySchema.optional(),
  defaultTemplate: paperTemplateSchema.optional(),
  defaultSize: paperSizeSchema.optional(),
  defaultPaperColour: paperColourSchema.optional(),
  archived: z.boolean().optional(),
});

export const updateNotebookPrefsSchema = z.object({
  railLabel: railLabelSchema.nullable().optional(),
  showOnRail: z.boolean().optional(),
  pinned: z.boolean().optional(),
});

export const createSectionSchema = z.object({
  id: idSchema,
  notebookId: idSchema,
  name: sectionNameSchema,
  colour: paletteColourSchema,
  sortKey: sortKeySchema,
});

export const updateSectionSchema = z.object({
  name: sectionNameSchema.optional(),
  colour: paletteColourSchema.optional(),
  sortKey: sortKeySchema.optional(),
});

/** Template, size and paper colour default to the notebook's. */
export const createPageSchema = z.object({
  id: idSchema,
  sectionId: idSchema,
  title: pageTitleSchema,
  sortKey: sortKeySchema,
  template: paperTemplateSchema.optional(),
  size: paperSizeSchema.optional(),
  paperColour: paperColourSchema.optional(),
});

/** A new `sectionId` moves the page (also into another notebook); send a new `sortKey` with it. */
export const updatePageSchema = z.object({
  title: pageTitleSchema.optional(),
  sortKey: sortKeySchema.optional(),
  sectionId: idSchema.optional(),
  template: paperTemplateSchema.optional(),
  size: paperSizeSchema.optional(),
  paperColour: paperColourSchema.optional(),
  favourite: z.boolean().optional(),
});

export const setPageTagsSchema = z.object({ tagIds: z.array(idSchema).max(100) });

export const createTagSchema = z.object({
  id: idSchema,
  name: tagNameSchema,
  colour: paletteColourSchema,
});

export const updateTagSchema = z.object({
  name: tagNameSchema.optional(),
  colour: paletteColourSchema.optional(),
});

export type CreateNotebook = z.infer<typeof createNotebookSchema>;
export type UpdateNotebook = z.infer<typeof updateNotebookSchema>;
export type UpdateNotebookPrefs = z.infer<typeof updateNotebookPrefsSchema>;
export type CreateSection = z.infer<typeof createSectionSchema>;
export type UpdateSection = z.infer<typeof updateSectionSchema>;
export type CreatePage = z.infer<typeof createPageSchema>;
export type UpdatePage = z.infer<typeof updatePageSchema>;
export type CreateTag = z.infer<typeof createTagSchema>;
export type UpdateTag = z.infer<typeof updateTagSchema>;

// ── One page, with its content ───────────────────────────────────────────────

export const pageSchema = pageSummarySchema.extend({
  notebookId: idSchema,
  /** Upgraded with migratePageContent() before it is sent, so always the current version. */
  content: pageContentSchema,
  revision: z.number().int(),
});

export type Page = z.infer<typeof pageSchema>;

// ── Trash ("Recently deleted") ───────────────────────────────────────────────

export const trashKindSchema = z.enum(['notebook', 'section', 'page']);

export const trashItemSchema = z.object({
  kind: trashKindSchema,
  id: idSchema,
  name: z.string(),
  /** Where it was, e.g. "Algebra Y9 › Fractions" for a page. Empty for notebooks. */
  location: z.string(),
  deletedAt: isoDate,
});

export type TrashKind = z.infer<typeof trashKindSchema>;
export type TrashItem = z.infer<typeof trashItemSchema>;
