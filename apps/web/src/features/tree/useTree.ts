/**
 * The navigation data (notebooks, sections, page titles, tags), loaded once from
 * GET /api/v1/tree and kept by TanStack Query. Every screen reads from this one copy,
 * so the sidebar, the bookshelf and (later) Ctrl+K are always in step and instant.
 */
import {
  compareSortKeys,
  type Notebook,
  type PageSummary,
  type Section,
  type Tree,
} from '@lemmaboard/schema';
import { useQuery } from '@tanstack/react-query';
import { api, isNetworkError } from '../../api/client.ts';
import { cachedTree, storeTree } from '../../local/page-cache.ts';

export const TREE_KEY = ['tree'];

export function useTree() {
  return useQuery({
    queryKey: TREE_KEY,
    queryFn: loadTree,
    // Also offline: the tree may be on this device (React Query would otherwise wait).
    networkMode: 'always',
    // Reload when coming back to the tab after a while, so changes from other devices show.
    staleTime: 30 * 1000,
  });
}

/** From the server, and stored on the device; offline, the copy stored last time. */
async function loadTree(): Promise<Tree> {
  try {
    const tree = await api<Tree>('/api/v1/tree');
    void storeTree(tree);
    return tree;
  } catch (error) {
    const stored = isNetworkError(error) ? await cachedTree() : undefined;
    if (stored) return stored;
    throw error;
  }
}

/** Sorts by sort key (by character code, like the server). Returns a new list. */
export function bySortKey<T extends { sortKey: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => compareSortKeys(a.sortKey, b.sortKey));
}

export function activeNotebooks(tree: Tree): Notebook[] {
  return bySortKey(tree.notebooks.filter((notebook) => notebook.archivedAt === null));
}

export function archivedNotebooks(tree: Tree): Notebook[] {
  return bySortKey(tree.notebooks.filter((notebook) => notebook.archivedAt !== null));
}

export function sectionsOf(tree: Tree, notebookId: string): Section[] {
  return bySortKey(tree.sections.filter((section) => section.notebookId === notebookId));
}

export function pagesOf(tree: Tree, sectionId: string): PageSummary[] {
  return bySortKey(tree.pages.filter((page) => page.sectionId === sectionId));
}

/** The notebook a page is in, or undefined if the page or its section is not in the tree. */
export function notebookOfPage(tree: Tree, pageId: string): Notebook | undefined {
  const page = tree.pages.find((p) => p.id === pageId);
  const section = page && tree.sections.find((s) => s.id === page.sectionId);
  return section && tree.notebooks.find((n) => n.id === section.notebookId);
}

/** The page to open for a notebook: the last one used, else the first one. */
export function startPageOf(tree: Tree, notebook: Notebook): PageSummary | undefined {
  const last = notebook.lastPageId && tree.pages.find((page) => page.id === notebook.lastPageId);
  if (last && notebookOfPage(tree, last.id)?.id === notebook.id) return last;
  for (const section of sectionsOf(tree, notebook.id)) {
    const [first] = pagesOf(tree, section.id);
    if (first) return first;
  }
  return undefined;
}

/** The page to open for a section: the one opened last, else its first page. */
export function startPageOfSection(tree: Tree, sectionId: string): PageSummary | undefined {
  const pages = pagesOf(tree, sectionId);
  const recent = [...pages].sort((a, b) =>
    (b.lastOpenedAt ?? '').localeCompare(a.lastOpenedAt ?? ''),
  )[0];
  return recent?.lastOpenedAt ? recent : pages[0];
}

export const UNTITLED_PAGE = 'Untitled page';

export function pageTitle(page: Pick<PageSummary, 'title'>): string {
  return page.title || UNTITLED_PAGE;
}
