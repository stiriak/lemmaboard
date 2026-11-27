import { describe, expect, it } from 'vitest';
import {
  PageContentError,
  emptyPageContent,
  migratePageContent,
  pageContentSchema,
  runMigrations,
  type PageContentMigration,
} from './page-content.ts';

describe('page content', () => {
  it('makes a valid empty page', () => {
    expect(pageContentSchema.safeParse(emptyPageContent()).success).toBe(true);
  });

  it('loads current-version content unchanged', () => {
    expect(migratePageContent({ schemaVersion: 1, elements: [] })).toEqual(emptyPageContent());
  });

  it.each([
    ['null', null],
    ['an array', []],
    ['a text', 'page'],
    ['no version', { elements: [] }],
    ['version 0', { schemaVersion: 0, elements: [] }],
    ['a version that is not a whole number', { schemaVersion: 1.5, elements: [] }],
    ['missing elements', { schemaVersion: 1 }],
    ['an element (none exist yet)', { schemaVersion: 1, elements: [{ id: 'x', type: 'stroke' }] }],
  ])('refuses %s', (_name, stored) => {
    expect(() => migratePageContent(stored)).toThrow(PageContentError);
  });

  it('refuses content from a newer Lemmaboard with a clear message', () => {
    expect(() => migratePageContent({ schemaVersion: 99, elements: [] })).toThrow(
      /Update Lemmaboard/,
    );
  });

  // The real list of migrations is empty, so these use made-up ones: pretend the current
  // version is 3 and check that older documents pass through the right steps in order.
  describe('runMigrations', () => {
    const migrations: Record<number, PageContentMigration> = {
      1: (document) => ({ ...document, steps: ['1→2'] }),
      2: (document) => ({ ...document, steps: [...(document['steps'] as string[]), '2→3'] }),
    };

    it('runs every step from the stored version up, in order, and sets the new version', () => {
      expect(runMigrations({ schemaVersion: 1 }, migrations, 3)).toEqual({
        schemaVersion: 3,
        steps: ['1→2', '2→3'],
      });
    });

    it('starts at the stored version', () => {
      expect(runMigrations({ schemaVersion: 2, steps: [] }, migrations, 3)).toEqual({
        schemaVersion: 3,
        steps: ['2→3'],
      });
    });

    it('does nothing for a document of the current version', () => {
      expect(runMigrations({ schemaVersion: 3, x: 1 }, migrations, 3)).toEqual({
        schemaVersion: 3,
        x: 1,
      });
    });

    it('fails clearly when a migration is missing', () => {
      expect(() => runMigrations({ schemaVersion: 1 }, {}, 2)).toThrow(
        /No migration from page content version 1/,
      );
    });
  });
});
