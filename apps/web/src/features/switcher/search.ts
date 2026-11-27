/**
 * Searching the navigation data by title (Ctrl+K): notebooks, sections and pages together.
 * A plain "contains" match, ignoring upper/lower case and accents ("ubung" finds "Übung").
 * "#homework" finds the pages with a tag whose name starts with "homework".
 * Searching inside pages (typed text, equations) comes in later phases.
 */
import type { Notebook, PageSummary, Section, Tree } from '@lemmaboard/schema';
import { bySortKey, pageTitle } from '../tree/useTree.ts';

export interface SearchResults {
  notebooks: Notebook[];
  sections: Section[];
  pages: PageSummary[];
}

/** At most this many results per kind, so the list stays quick with thousands of pages. */
export const MAX_RESULTS = 50;

/** Lower case, without accents, for comparing. */
export function normalise(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase()
    .trim();
}

/** Sections and pages inside archived notebooks are not searched; the notebooks themselves are. */
export function searchTree(tree: Tree, query: string): SearchResults {
  const archived = new Set(tree.notebooks.filter((n) => n.archivedAt).map((n) => n.id));
  const sections = tree.sections.filter((s) => !archived.has(s.notebookId));
  const sectionIds = new Set(sections.map((s) => s.id));
  const pages = tree.pages.filter((p) => sectionIds.has(p.sectionId));

  const trimmed = query.trim();
  if (trimmed.startsWith('#')) {
    const tagQuery = normalise(trimmed.slice(1));
    const tagIds = new Set(
      tree.tags.filter((tag) => normalise(tag.name).startsWith(tagQuery)).map((t) => t.id),
    );
    const tagged = pages.filter((page) => page.tagIds.some((id) => tagIds.has(id)));
    return { notebooks: [], sections: [], pages: bySortKey(tagged).slice(0, MAX_RESULTS) };
  }

  const words = normalise(trimmed).split(/\s+/).filter(Boolean);
  // Every word must appear (in any order): "fra add" finds "Adding fractions".
  const matches = (text: string) => {
    const haystack = normalise(text);
    return words.every((word) => haystack.includes(word));
  };
  return {
    notebooks: bySortKey(tree.notebooks.filter((n) => matches(n.name))).slice(0, MAX_RESULTS),
    sections: bySortKey(sections.filter((s) => matches(s.name))).slice(0, MAX_RESULTS),
    pages: bySortKey(pages.filter((p) => matches(pageTitle(p)))).slice(0, MAX_RESULTS),
  };
}
