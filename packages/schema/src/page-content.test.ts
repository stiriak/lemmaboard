import { describe, expect, it } from 'vitest';
import {
  PageContentError,
  emptyPageContent,
  migratePageContent,
  pageContentSchema,
  runMigrations,
  type PageContentMigration,
} from './page-content.ts';

const stroke = {
  id: '0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b',
  type: 'stroke',
  z: 'a0',
  tool: 'pen',
  colour: 'okabe:blue',
  width: 0.6,
  pressure: true,
  points: [
    [10, 20, 0.5],
    [11.25, 20.5, 0.62],
  ],
};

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
    ['a broken element', { schemaVersion: 1, elements: [{ id: 'x', type: 'stroke' }] }],
    ['an unknown element type', { schemaVersion: 1, elements: [{ ...stroke, type: 'hologram' }] }],
  ])('refuses %s', (_name, stored) => {
    expect(() => migratePageContent(stored)).toThrow(PageContentError);
  });

  it('loads a page with a stroke', () => {
    const page = migratePageContent({ schemaVersion: 1, elements: [stroke] });
    expect(page.elements).toEqual([stroke]);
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
