import type { Tree } from '@lemmaboard/schema';
import { describe, expect, it } from 'vitest';
import { normalise, searchTree } from './search.ts';

const notebook = (id: string, name: string, archived = false) => ({
  id,
  name,
  colour: 'okabe:blue' as const,
  defaultTemplate: 'blank' as const,
  defaultSize: { kind: 'infinite' as const },
  defaultPaperColour: 'auto' as const,
  sortKey: `a${id}`,
  archivedAt: archived ? '2026-01-01T00:00:00.000Z' : null,
  railLabel: null,
  showOnRail: id !== 'n2',
  pinned: false,
  lastPageId: null,
  lastOpenedAt: null,
});
const page = (id: string, sectionId: string, title: string, tagIds: string[] = []) => ({
  id,
  sectionId,
  title,
  template: 'blank' as const,
  size: { kind: 'infinite' as const },
  paperColour: 'auto' as const,
  sortKey: `a${id}`,
  tagIds,
  favourite: false,
  lastOpenedAt: null,
  updatedAt: '2026-01-01T00:00:00.000Z',
});

const tree: Tree = {
  notebooks: [
    notebook('n1', 'Algebra Y9'),
    notebook('n2', 'Übungen'),
    notebook('n3', 'Old algebra', true),
  ],
  sections: [
    { id: 's1', notebookId: 'n1', name: 'Fractions', colour: 'okabe:blue', sortKey: 'a0' },
    { id: 's2', notebookId: 'n3', name: 'Fractions (old)', colour: 'okabe:blue', sortKey: 'a1' },
  ],
  pages: [
    page('p1', 's1', 'Adding fractions', ['t1']),
    page('p2', 's1', 'Subtracting fractions', ['t2']),
    page('p3', 's1', ''),
    page('p4', 's2', 'Adding fractions (old)', ['t1']),
  ],
  tags: [
    { id: 't1', name: 'Homework', colour: 'okabe:blue' },
    { id: 't2', name: 'Exam', colour: 'okabe:blue' },
  ],
};

const ids = (list: { id: string }[]) => list.map((item) => item.id);

describe('searchTree', () => {
  it('finds notebooks, sections and pages by title, ignoring case', () => {
    const results = searchTree(tree, 'FRACTIONS');
    expect(ids(results.sections)).toEqual(['s1']);
    expect(ids(results.pages)).toEqual(['p1', 'p2']);
  });

  it('needs every word, in any order', () => {
    expect(ids(searchTree(tree, 'fra add').pages)).toEqual(['p1']);
  });

  it('ignores accents and finds notebooks hidden from the rail', () => {
    expect(ids(searchTree(tree, 'ubung').notebooks)).toEqual(['n2']);
  });

  it('lists archived notebooks but not what is inside them', () => {
    const results = searchTree(tree, 'old');
    expect(ids(results.notebooks)).toEqual(['n3']);
    expect(results.sections).toEqual([]);
    expect(results.pages).toEqual([]);
  });

  it('finds untitled pages as "Untitled page"', () => {
    expect(ids(searchTree(tree, 'untitled').pages)).toEqual(['p3']);
  });

  it('finds pages by tag with #', () => {
    expect(ids(searchTree(tree, '#home').pages)).toEqual(['p1']);
    expect(ids(searchTree(tree, '#EXAM').pages)).toEqual(['p2']);
    expect(searchTree(tree, '#nothing').pages).toEqual([]);
  });
});

describe('normalise', () => {
  it('removes accents and case', () => {
    expect(normalise(' Übung Éléve ')).toBe('ubung eleve');
  });
});
