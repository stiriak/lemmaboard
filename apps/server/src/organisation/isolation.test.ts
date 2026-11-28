/**
 * Organisations (schools) must never see or change each other's notebooks, sections, pages
 * or tags. "Another school" tries every route on our things; each attempt must fail with
 * the same answer as for an ID that does not exist, and change nothing.
 */
import { newId, type Tree } from '@lemmaboard/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  apiAs,
  createNotebookWithPage,
  otherOrganisationSession,
  type Api,
} from '../testing/organisation-helpers.ts';
import { createTestApp } from '../testing/test-app.ts';

let t: Awaited<ReturnType<typeof createTestApp>>;
let ours: Api;
let theirs: Api;
let mine: Awaited<ReturnType<typeof createNotebookWithPage>> & { tagId: string };
let treeBefore: Tree;

beforeEach(async () => {
  t = await createTestApp();
  ours = apiAs(t, await t.login());
  theirs = apiAs(t, await otherOrganisationSession(t));
  const created = await createNotebookWithPage(ours);
  const tag = await ours.createTag('Homework');
  await ours.expectStatus(200, 'PUT', `/api/v1/pages/${created.page.id}/tags`, {
    tagIds: [tag.id],
  });
  mine = { ...created, tagId: tag.id };
  treeBefore = await ours.tree();
});
afterEach(async () => {
  // Whatever the other school tried, our data is unchanged.
  expect(await ours.tree()).toEqual(treeBefore);
  await t.close();
});

describe('another organisation', () => {
  it('sees nothing of ours in its tree, settings or trash', async () => {
    expect(await theirs.tree()).toEqual({ notebooks: [], sections: [], pages: [], tags: [] });
    expect(await theirs.expectStatus(200, 'GET', '/api/v1/trash')).toEqual([]);
  });

  it('cannot open our page', async () => {
    expect((await theirs.send('GET', `/api/v1/pages/${mine.page.id}`)).statusCode).toBe(404);
  });

  it.each([
    [
      'rename our notebook',
      () => ['PATCH', `/api/v1/notebooks/${mine.notebook.id}`, { name: 'Mine now' }],
    ],
    [
      'archive our notebook',
      () => ['PATCH', `/api/v1/notebooks/${mine.notebook.id}`, { archived: true }],
    ],
    [
      'change prefs of our notebook',
      () => ['PATCH', `/api/v1/notebooks/${mine.notebook.id}/prefs`, { pinned: true }],
    ],
    ['delete our notebook', () => ['DELETE', `/api/v1/notebooks/${mine.notebook.id}`]],
    ['rename our section', () => ['PATCH', `/api/v1/sections/${mine.section.id}`, { name: 'X' }]],
    ['delete our section', () => ['DELETE', `/api/v1/sections/${mine.section.id}`]],
    ['rename our page', () => ['PATCH', `/api/v1/pages/${mine.page.id}`, { title: 'X' }]],
    ['favourite our page', () => ['PATCH', `/api/v1/pages/${mine.page.id}`, { favourite: true }]],
    ['mark our page as opened', () => ['POST', `/api/v1/pages/${mine.page.id}/opened`]],
    [
      'change the tags of our page',
      () => ['PUT', `/api/v1/pages/${mine.page.id}/tags`, { tagIds: [] }],
    ],
    [
      'change what is drawn on our page',
      () => [
        'POST',
        `/api/v1/pages/${mine.page.id}/changes`,
        { changes: [{ op: 'remove', id: newId() }] },
      ],
    ],
    ['delete our page', () => ['DELETE', `/api/v1/pages/${mine.page.id}`]],
    ['rename our tag', () => ['PATCH', `/api/v1/tags/${mine.tagId}`, { name: 'X' }]],
    ['delete our tag', () => ['DELETE', `/api/v1/tags/${mine.tagId}`]],
    [
      'create a section in our notebook',
      () => [
        'POST',
        '/api/v1/sections',
        {
          id: newId(),
          notebookId: mine.notebook.id,
          name: 'X',
          colour: 'okabe:blue',
          sortKey: 'a0',
        },
      ],
    ],
    [
      'create a page in our section',
      () => [
        'POST',
        '/api/v1/pages',
        { id: newId(), sectionId: mine.section.id, title: 'X', sortKey: 'a0' },
      ],
    ],
  ] as const)('cannot %s (404, like an unknown ID)', async (_name, request) => {
    const [method, url, payload] = request() as [Parameters<Api['send']>[0], string, object?];
    expect((await theirs.send(method, url, payload)).statusCode).toBe(404);
  });

  it('cannot move its own page into our section', async () => {
    const own = await createNotebookWithPage(theirs);
    const response = await theirs.send('PATCH', `/api/v1/pages/${own.page.id}`, {
      sectionId: mine.section.id,
    });
    expect(response.statusCode).toBe(404);
  });

  it('cannot put our tag on its own page', async () => {
    const own = await createNotebookWithPage(theirs);
    const response = await theirs.send('PUT', `/api/v1/pages/${own.page.id}/tags`, {
      tagIds: [mine.tagId],
    });
    expect(response.statusCode).toBe(400);
  });

  it('cannot create something with the ID of ours (no overwriting)', async () => {
    const response = await theirs.send('POST', '/api/v1/notebooks', {
      id: mine.notebook.id,
      name: 'Taken over',
      colour: 'okabe:blue',
      sortKey: 'a0',
    });
    // 409 only says "this ID is taken"; it does not show anything of ours.
    expect(response.statusCode).toBe(409);
  });

  it('may use the same tag names as we do', async () => {
    await theirs.createTag('Homework');
  });

  it('cannot restore or delete for good from our trash', async () => {
    await ours.expectStatus(204, 'DELETE', `/api/v1/pages/${mine.page.id}`);
    expect(
      (await theirs.send('POST', `/api/v1/trash/page/${mine.page.id}/restore`)).statusCode,
    ).toBe(404);
    expect((await theirs.send('DELETE', `/api/v1/trash/page/${mine.page.id}`)).statusCode).toBe(
      404,
    );
    expect(await theirs.expectStatus(200, 'GET', '/api/v1/trash')).toEqual([]);
    // Put it back, so the check after each test sees our data unchanged.
    await ours.expectStatus(204, 'POST', `/api/v1/trash/page/${mine.page.id}/restore`);
  });
});
