import { DEFAULT_PAPER_SIZE, newId, presetSize } from '@lemmaboard/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { apiAs, type Api } from '../testing/organisation-helpers.ts';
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

describe('notebooks', () => {
  it('need a login', async () => {
    const response = await t.request({ method: 'GET', url: '/api/v1/tree' });
    expect(response.statusCode).toBe(401);
  });

  it('start empty', async () => {
    expect(await api.tree()).toEqual({ notebooks: [], sections: [], pages: [], tags: [] });
  });

  it('are created with A4 blank paper and the default rail settings', async () => {
    const notebook = await api.createNotebook({ name: '  Algebra Y9  ' });
    expect(notebook).toMatchObject({
      name: 'Algebra Y9',
      colour: 'okabe:blue',
      defaultTemplate: 'blank',
      defaultSize: DEFAULT_PAPER_SIZE,
      archivedAt: null,
      railLabel: null,
      showOnRail: true,
      pinned: false,
      lastPageId: null,
    });
    expect((await api.tree()).notebooks).toEqual([notebook]);
  });

  it('can be created hidden from the rail', async () => {
    const notebook = await api.createNotebook({ showOnRail: false });
    expect(notebook.showOnRail).toBe(false);
  });

  it('refuse an ID that already exists', async () => {
    const notebook = await api.createNotebook();
    const response = await api.send('POST', '/api/v1/notebooks', {
      id: notebook.id,
      name: 'Copy',
      colour: 'okabe:blue',
      sortKey: 'b00',
    });
    expect(response.statusCode).toBe(409);
  });

  it.each([
    ['an empty name', { name: '   ' }],
    ['an unknown colour', { colour: 'red' }],
    ['a broken sort key', { sortKey: 'a 0' }],
    ['a wrong paper size', { defaultSize: { kind: 'fixed', preset: 'a4', width: 1, height: 2 } }],
    ['a broken ID', { id: 'not-a-uuid' }],
  ])('refuse %s', async (_name, fields) => {
    const response = await api.send('POST', '/api/v1/notebooks', {
      id: newId(),
      name: 'Algebra',
      colour: 'okabe:blue',
      sortKey: 'a0',
      ...fields,
    });
    expect(response.statusCode).toBe(400);
  });

  it('are listed in sort key order', async () => {
    const second = await api.createNotebook({ name: 'Second', sortKey: 'a1' });
    const first = await api.createNotebook({ name: 'First', sortKey: 'a0' });
    const between = await api.createNotebook({ name: 'Between', sortKey: 'a0V' });
    expect((await api.tree()).notebooks.map((n) => n.id)).toEqual([
      first.id,
      between.id,
      second.id,
    ]);
  });

  it('can be renamed, recoloured, reordered and given other paper defaults', async () => {
    const notebook = await api.createNotebook();
    const landscape = presetSize('screen-16-9', 'landscape');
    const updated = await api.expectStatus(200, 'PATCH', `/api/v1/notebooks/${notebook.id}`, {
      name: 'Geometry',
      colour: 'okabe:vermillion',
      sortKey: 'Zz',
      defaultTemplate: 'grid',
      defaultSize: landscape,
    });
    expect(updated).toMatchObject({
      name: 'Geometry',
      colour: 'okabe:vermillion',
      sortKey: 'Zz',
      defaultTemplate: 'grid',
      defaultSize: landscape,
    });
  });

  it('can be archived and brought back', async () => {
    const notebook = await api.createNotebook();
    const archived = await api.expectStatus<{ archivedAt: string | null }>(
      200,
      'PATCH',
      `/api/v1/notebooks/${notebook.id}`,
      { archived: true },
    );
    expect(archived.archivedAt).not.toBeNull();
    // Archived notebooks stay in the tree (for the "Archived" shelf).
    expect((await api.tree()).notebooks[0]?.archivedAt).toBe(archived.archivedAt);
    const back = await api.expectStatus<{ archivedAt: string | null }>(
      200,
      'PATCH',
      `/api/v1/notebooks/${notebook.id}`,
      { archived: false },
    );
    expect(back.archivedAt).toBeNull();
  });

  it('keep the user’s rail label, rail visibility and pin', async () => {
    const notebook = await api.createNotebook();
    const url = `/api/v1/notebooks/${notebook.id}/prefs`;
    await api.expectStatus(200, 'PATCH', url, { railLabel: 'Alg', pinned: true });
    const updated = await api.expectStatus(200, 'PATCH', url, { showOnRail: false });
    expect(updated).toMatchObject({ railLabel: 'Alg', pinned: true, showOnRail: false });
    // null goes back to the label made from the name.
    expect(await api.expectStatus(200, 'PATCH', url, { railLabel: null })).toMatchObject({
      railLabel: null,
    });
    // An empty change is fine too.
    expect(await api.expectStatus(200, 'PATCH', url, {})).toMatchObject({ pinned: true });
  });

  it('refuse a rail label longer than 3 characters', async () => {
    const notebook = await api.createNotebook();
    const response = await api.send('PATCH', `/api/v1/notebooks/${notebook.id}/prefs`, {
      railLabel: 'ALGB',
    });
    expect(response.statusCode).toBe(400);
  });

  it('answer 404 for an unknown notebook', async () => {
    const response = await api.send('PATCH', `/api/v1/notebooks/${newId()}`, { name: 'X' });
    expect(response.statusCode).toBe(404);
  });
});
