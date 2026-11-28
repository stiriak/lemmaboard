/**
 * Reading notebooks, sections, pages and tags in the shape the API sends them
 * (see packages/schema/src/organisation.ts).
 */
import type { Notebook, PageSummary, Section, Tag, Tree } from '@lemmaboard/schema';
import { and, asc, eq, isNull } from 'drizzle-orm';
import type { Db } from '../db/database.ts';
import {
  notebookUserPrefs,
  notebooks,
  pageTags,
  pageUserPrefs,
  pages,
  sections,
  tags,
} from '../db/schema/index.ts';

const iso = (date: Date | null) => (date ? date.toISOString() : null);

/** The columns of a notebook plus the user's own choices for it. */
function notebookColumns() {
  return {
    notebook: notebooks,
    railLabel: notebookUserPrefs.railLabel,
    showOnRail: notebookUserPrefs.showOnRail,
    pinned: notebookUserPrefs.pinned,
    lastPageId: notebookUserPrefs.lastPageId,
    lastOpenedAt: notebookUserPrefs.lastOpenedAt,
  };
}

type NotebookRow = {
  notebook: typeof notebooks.$inferSelect;
  railLabel: string | null;
  showOnRail: boolean | null;
  pinned: boolean | null;
  lastPageId: string | null;
  lastOpenedAt: Date | null;
};
// `$inferSelect` is the TypeScript type of one row, worked out by Drizzle from the table.

function toNotebook(row: NotebookRow): Notebook {
  const { notebook } = row;
  return {
    id: notebook.id,
    name: notebook.name,
    colour: notebook.colour,
    defaultTemplate: notebook.defaultTemplate,
    defaultSize: notebook.defaultSize,
    defaultPaperColour: notebook.defaultPaperColour,
    sortKey: notebook.sortKey,
    archivedAt: iso(notebook.archivedAt),
    // No prefs row yet means the defaults (the left join gives null).
    railLabel: row.railLabel,
    showOnRail: row.showOnRail ?? true,
    pinned: row.pinned ?? false,
    lastPageId: row.lastPageId,
    lastOpenedAt: iso(row.lastOpenedAt),
  };
}

function notebookQuery(db: Db, userId: string) {
  return db
    .select(notebookColumns())
    .from(notebooks)
    .leftJoin(
      notebookUserPrefs,
      and(eq(notebookUserPrefs.notebookId, notebooks.id), eq(notebookUserPrefs.userId, userId)),
    );
}

/** One notebook as the API sends it (call findNotebook first to check access). */
export async function notebookView(db: Db, userId: string, id: string): Promise<Notebook> {
  const [row] = await notebookQuery(db, userId).where(eq(notebooks.id, id));
  if (!row) throw new Error(`Notebook ${id} vanished`);
  return toNotebook(row);
}

export function toSection(section: typeof sections.$inferSelect): Section {
  return {
    id: section.id,
    notebookId: section.notebookId,
    name: section.name,
    colour: section.colour,
    sortKey: section.sortKey,
  };
}

export function toTag(tag: typeof tags.$inferSelect): Tag {
  return { id: tag.id, name: tag.name, colour: tag.colour };
}

type PageRow = {
  page: typeof pages.$inferSelect;
  favourite: boolean | null;
  lastOpenedAt: Date | null;
};

function toPageSummary(row: PageRow, tagIds: string[]): PageSummary {
  const { page } = row;
  return {
    id: page.id,
    sectionId: page.sectionId,
    title: page.title,
    template: page.template,
    size: page.size,
    paperColour: page.paperColour,
    sortKey: page.sortKey,
    tagIds,
    favourite: row.favourite ?? false,
    lastOpenedAt: iso(row.lastOpenedAt),
    updatedAt: page.updatedAt.toISOString(),
  };
}

function pageQuery(db: Db, userId: string) {
  return db
    .select({
      page: pages,
      favourite: pageUserPrefs.favourite,
      lastOpenedAt: pageUserPrefs.lastOpenedAt,
    })
    .from(pages)
    .leftJoin(
      pageUserPrefs,
      and(eq(pageUserPrefs.pageId, pages.id), eq(pageUserPrefs.userId, userId)),
    );
}

/** Tag IDs of one page, sorted by tag name. */
async function tagIdsOfPage(db: Db, pageId: string): Promise<string[]> {
  const rows = await db
    .select({ tagId: pageTags.tagId })
    .from(pageTags)
    .innerJoin(tags, eq(tags.id, pageTags.tagId))
    .where(eq(pageTags.pageId, pageId))
    .orderBy(asc(tags.name));
  return rows.map((row) => row.tagId);
}

/** One page's summary (call findPage first to check access). */
export async function pageSummaryView(db: Db, userId: string, id: string): Promise<PageSummary> {
  const [row] = await pageQuery(db, userId).where(eq(pages.id, id));
  if (!row) throw new Error(`Page ${id} vanished`);
  return toPageSummary(row, await tagIdsOfPage(db, id));
}

/**
 * Everything the navigation needs, for one user. Leaves out the trash: deleted notebooks,
 * deleted sections and what is inside them, and deleted pages. Sorted by sort key.
 */
export async function loadTree(db: Db, organisationId: string, userId: string): Promise<Tree> {
  const notebookRows = await notebookQuery(db, userId)
    .where(and(eq(notebooks.organisationId, organisationId), isNull(notebooks.deletedAt)))
    .orderBy(asc(notebooks.sortKey));

  const sectionRows = await db
    .select({ section: sections })
    .from(sections)
    .innerJoin(notebooks, eq(notebooks.id, sections.notebookId))
    .where(
      and(
        eq(sections.organisationId, organisationId),
        isNull(sections.deletedAt),
        isNull(notebooks.deletedAt),
      ),
    )
    .orderBy(asc(sections.sortKey));

  const pageRows = await pageQuery(db, userId)
    .innerJoin(sections, eq(sections.id, pages.sectionId))
    .innerJoin(notebooks, eq(notebooks.id, sections.notebookId))
    .where(
      and(
        eq(pages.organisationId, organisationId),
        isNull(pages.deletedAt),
        isNull(sections.deletedAt),
        isNull(notebooks.deletedAt),
      ),
    )
    .orderBy(asc(pages.sortKey));

  const tagRows = await db
    .select()
    .from(tags)
    .where(eq(tags.organisationId, organisationId))
    .orderBy(asc(tags.name));

  // All tag links of the organisation in one query (not a list of page IDs, which could be
  // thousands long).
  const tagLinks = await db
    .select({ pageId: pageTags.pageId, tagId: pageTags.tagId })
    .from(pageTags)
    .innerJoin(tags, eq(tags.id, pageTags.tagId))
    .where(eq(tags.organisationId, organisationId))
    .orderBy(asc(tags.name));
  const tagIds = new Map<string, string[]>();
  for (const link of tagLinks) {
    tagIds.set(link.pageId, [...(tagIds.get(link.pageId) ?? []), link.tagId]);
  }

  return {
    notebooks: notebookRows.map(toNotebook),
    sections: sectionRows.map((row) => toSection(row.section)),
    pages: pageRows.map((row) => toPageSummary(row, tagIds.get(row.page.id) ?? [])),
    tags: tagRows.map(toTag),
  };
}
