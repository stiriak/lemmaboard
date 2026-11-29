import {
  emptyPageContent,
  newId,
  presetSize,
  type Page,
  type PageSummary,
  type UserSettings,
} from '@lemmaboard/schema';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { pages, users } from '../db/schema/index.ts';
import { apiAs, createNotebookWithPage, type Api } from '../testing/organisation-helpers.ts';
import { createTestApp } from '../testing/test-app.ts';

let t: Awaited<ReturnType<typeof createTestApp>>;
let api: Api;

beforeEach(async () => {
  t = await createTestApp();
  api = apiAs(t, await t.login());
});
afterEach(async () => {
  await t.close();
});

describe('sections', () => {
  it('are created in a notebook and listed in order', async () => {
    const notebook = await api.createNotebook();
    const b = await api.createSection(notebook.id, { name: 'B', sortKey: 'a1' });
    const a = await api.createSection(notebook.id, { name: 'A', sortKey: 'a0' });
    expect((await api.tree()).sections).toEqual([a, b]);
    expect(a).toMatchObject({ notebookId: notebook.id, name: 'A', colour: 'okabe:orange' });
  });

  it('can be renamed, recoloured and reordered', async () => {
    const notebook = await api.createNotebook();
    const section = await api.createSection(notebook.id);
    const updated = await api.expectStatus(200, 'PATCH', `/api/v1/sections/${section.id}`, {
      name: 'Decimals',
      colour: 'okabe:yellow',
      sortKey: 'b00',
    });
    expect(updated).toMatchObject({ name: 'Decimals', colour: 'okabe:yellow', sortKey: 'b00' });
  });

  it('cannot be created in an unknown notebook', async () => {
    const response = await api.send('POST', '/api/v1/sections', {
      id: newId(),
      notebookId: newId(),
      name: 'X',
      colour: 'okabe:blue',
      sortKey: 'a0',
    });
    expect(response.statusCode).toBe(404);
  });
});

describe('pages', () => {
  it('take the paper defaults of their notebook', async () => {
    const size = presetSize('a5', 'landscape');
    const notebook = await api.createNotebook({ defaultTemplate: 'lined', defaultSize: size });
    const section = await api.createSection(notebook.id);
    const page = await api.createPage(section.id);
    expect(page).toMatchObject({ template: 'lined', size, tagIds: [], favourite: false });
  });

  it('can have their own paper, including infinite', async () => {
    const { section } = await createNotebookWithPage(api);
    const page = await api.createPage(section.id, {
      template: 'graph',
      size: { kind: 'infinite' },
    });
    expect(page).toMatchObject({ template: 'graph', size: { kind: 'infinite' } });
  });

  it('take the paper colour of their notebook, and may have their own', async () => {
    const notebook = await api.createNotebook({ defaultPaperColour: 'cream' });
    const section = await api.createSection(notebook.id);
    expect((await api.createPage(section.id)).paperColour).toBe('cream');
    const own = await api.createPage(section.id, { paperColour: 'dark' });
    expect(own.paperColour).toBe('dark');
    const changed = await api.expectStatus<PageSummary>(200, 'PATCH', `/api/v1/pages/${own.id}`, {
      paperColour: 'green',
    });
    expect(changed.paperColour).toBe('green');
  });

  it('use the user’s own paper when Settings → Paper says so, part by part', async () => {
    const notebook = await api.createNotebook({ defaultTemplate: 'lined' });
    const section = await api.createSection(notebook.id);
    const paper = { template: 'grid', size: presetSize('a5', 'portrait'), colour: 'blue' };
    const all = (from: string) => ({ template: from, size: from, colour: from });
    await api.expectStatus(200, 'PUT', '/api/v1/settings/new-page-paper', {
      from: all('mine'),
      paper,
    });
    expect(await api.createPage(section.id)).toMatchObject({
      template: 'grid',
      size: paper.size,
      paperColour: 'blue',
    });
    // Pattern and size from the notebook, colour mine.
    await api.expectStatus(200, 'PUT', '/api/v1/settings/new-page-paper', {
      from: { ...all('notebook'), colour: 'mine' },
      paper,
    });
    expect(await api.createPage(section.id)).toMatchObject({
      template: 'lined',
      size: presetSize('a4', 'portrait'),
      paperColour: 'blue',
    });
    await api.expectStatus(200, 'PUT', '/api/v1/settings/new-page-paper', {
      from: all('notebook'),
      paper,
    });
    expect(await api.createPage(section.id)).toMatchObject({
      template: 'lined',
      paperColour: 'auto',
    });
  });

  it('understand the old Settings → Paper choice (one for all parts)', async () => {
    const notebook = await api.createNotebook({ defaultTemplate: 'lined' });
    const section = await api.createSection(notebook.id);
    const paper = { template: 'dotted', size: { kind: 'infinite' }, colour: 'pink' };
    // As stored before 2026-11-28 (only one test user, so no WHERE needed).
    await t.db.update(users).set({ settings: { newPagePaper: { from: 'mine', paper } } });
    expect(await api.createPage(section.id)).toMatchObject({
      template: 'dotted',
      paperColour: 'pink',
    });
    const settings = await api.expectStatus<UserSettings>(200, 'GET', '/api/v1/settings');
    expect(settings.newPagePaper?.from).toEqual({ template: 'mine', size: 'mine', colour: 'mine' });
  });

  it('may have an empty title', async () => {
    const { section } = await createNotebookWithPage(api);
    expect((await api.createPage(section.id, { title: '' })).title).toBe('');
  });

  it('are opened with their (empty, versioned) content', async () => {
    const { notebook, page } = await createNotebookWithPage(api);
    const full = await api.expectStatus<Page>(200, 'GET', `/api/v1/pages/${page.id}`);
    expect(full).toMatchObject({
      id: page.id,
      notebookId: notebook.id,
      content: emptyPageContent(),
      revision: 1,
    });
  });

  it('report unreadable stored content instead of sending it', async () => {
    const { page } = await createNotebookWithPage(api);
    await t.db
      .update(pages)
      .set({ content: { schemaVersion: 99, elements: [] } as never })
      .where(eq(pages.id, page.id));
    const response = await api.send('GET', `/api/v1/pages/${page.id}`);
    expect(response.statusCode).toBe(500);
    expect(response.json().message).toMatch(/Update Lemmaboard/);
  });

  it('can be renamed and given other paper', async () => {
    const { page } = await createNotebookWithPage(api);
    const updated = await api.expectStatus<PageSummary>(200, 'PATCH', `/api/v1/pages/${page.id}`, {
      title: 'Subtracting fractions',
      template: 'dotted',
      size: presetSize('screen-4-3', 'landscape'),
    });
    expect(updated).toMatchObject({ title: 'Subtracting fractions', template: 'dotted' });
    expect(Date.parse(updated.updatedAt)).toBeGreaterThanOrEqual(Date.parse(page.updatedAt));
  });

  it('can be moved to a section in another notebook', async () => {
    const first = await createNotebookWithPage(api, 'Algebra');
    const second = await createNotebookWithPage(api, 'Geometry');
    const moved = await api.expectStatus<PageSummary>(
      200,
      'PATCH',
      `/api/v1/pages/${first.page.id}`,
      { sectionId: second.section.id, sortKey: 'Zz' },
    );
    expect(moved).toMatchObject({ sectionId: second.section.id, sortKey: 'Zz' });
    const full = await api.expectStatus<Page>(200, 'GET', `/api/v1/pages/${first.page.id}`);
    expect(full.notebookId).toBe(second.notebook.id);
  });

  it('cannot be moved into an unknown section', async () => {
    const { page } = await createNotebookWithPage(api);
    const response = await api.send('PATCH', `/api/v1/pages/${page.id}`, { sectionId: newId() });
    expect(response.statusCode).toBe(404);
  });

  it('can be made a favourite and back', async () => {
    const { page } = await createNotebookWithPage(api);
    const url = `/api/v1/pages/${page.id}`;
    expect(await api.expectStatus(200, 'PATCH', url, { favourite: true })).toMatchObject({
      favourite: true,
    });
    expect((await api.tree()).pages[0]?.favourite).toBe(true);
    expect(await api.expectStatus(200, 'PATCH', url, { favourite: false })).toMatchObject({
      favourite: false,
    });
  });

  it('remember when they were opened, and the notebook remembers its last page', async () => {
    const { notebook, page } = await createNotebookWithPage(api);
    await api.expectStatus(204, 'POST', `/api/v1/pages/${page.id}/opened`);
    const tree = await api.tree();
    expect(tree.pages[0]?.lastOpenedAt).not.toBeNull();
    expect(tree.notebooks[0]).toMatchObject({ id: notebook.id, lastPageId: page.id });
    expect(tree.notebooks[0]?.lastOpenedAt).not.toBeNull();
  });

  it('answer 404 for an unknown page', async () => {
    expect((await api.send('GET', `/api/v1/pages/${newId()}`)).statusCode).toBe(404);
  });
});
