import { newId, type TrashItem } from '@lemmaboard/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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

const trash = () => api.expectStatus<TrashItem[]>(200, 'GET', '/api/v1/trash');

describe('the trash', () => {
  it('takes a deleted page, which can be restored', async () => {
    const { page } = await createNotebookWithPage(api);
    await api.expectStatus(204, 'DELETE', `/api/v1/pages/${page.id}`);
    expect((await api.tree()).pages).toEqual([]);
    expect((await api.send('GET', `/api/v1/pages/${page.id}`)).statusCode).toBe(404);
    expect(await trash()).toMatchObject([
      { kind: 'page', id: page.id, name: page.title, location: 'Algebra Y9 › Fractions' },
    ]);

    await api.expectStatus(204, 'POST', `/api/v1/trash/page/${page.id}/restore`);
    expect((await api.tree()).pages.map((p) => p.id)).toEqual([page.id]);
    expect(await trash()).toEqual([]);
  });

  it('hides everything inside a deleted notebook, and brings it all back', async () => {
    const { notebook, section, page } = await createNotebookWithPage(api);
    await api.expectStatus(204, 'DELETE', `/api/v1/notebooks/${notebook.id}`);
    expect(await api.tree()).toMatchObject({ notebooks: [], sections: [], pages: [] });
    // Only the notebook is listed, not what is inside it.
    expect((await trash()).map((item) => item.id)).toEqual([notebook.id]);
    // Its pages cannot be opened or changed while it is in the trash.
    expect((await api.send('GET', `/api/v1/pages/${page.id}`)).statusCode).toBe(404);
    expect(
      (
        await api.send('POST', '/api/v1/pages', {
          id: newId(),
          sectionId: section.id,
          title: '',
          sortKey: 'a0',
        })
      ).statusCode,
    ).toBe(404);

    await api.expectStatus(204, 'POST', `/api/v1/trash/notebook/${notebook.id}/restore`);
    const tree = await api.tree();
    expect(tree.sections.map((s) => s.id)).toEqual([section.id]);
    expect(tree.pages.map((p) => p.id)).toEqual([page.id]);
  });

  it('keeps a page deleted on its own in the trash when its section is restored', async () => {
    const { section, page } = await createNotebookWithPage(api);
    await api.expectStatus(204, 'DELETE', `/api/v1/pages/${page.id}`);
    await api.expectStatus(204, 'DELETE', `/api/v1/sections/${section.id}`);
    // While the section is deleted, only the section is listed.
    expect((await trash()).map((item) => item.kind)).toEqual(['section']);
    await api.expectStatus(204, 'POST', `/api/v1/trash/section/${section.id}/restore`);
    expect((await trash()).map((item) => item.id)).toEqual([page.id]);
  });

  it('lists the newest first', async () => {
    const { notebook, section, page } = await createNotebookWithPage(api);
    const other = await api.createPage(section.id, { title: 'Other' });
    await api.expectStatus(204, 'DELETE', `/api/v1/pages/${page.id}`);
    await api.expectStatus(204, 'DELETE', `/api/v1/pages/${other.id}`);
    await api.expectStatus(204, 'DELETE', `/api/v1/notebooks/${notebook.id}`);
    expect((await trash()).map((item) => item.id)).toEqual([notebook.id]);
    await api.expectStatus(204, 'POST', `/api/v1/trash/notebook/${notebook.id}/restore`);
    expect((await trash()).map((item) => item.id)).toEqual([other.id, page.id]);
  });

  it('deletes for good, with everything inside', async () => {
    const { notebook, page } = await createNotebookWithPage(api);
    const tag = await api.createTag('Homework');
    await api.expectStatus(200, 'PUT', `/api/v1/pages/${page.id}/tags`, { tagIds: [tag.id] });
    await api.expectStatus(204, 'POST', `/api/v1/pages/${page.id}/opened`);
    await api.expectStatus(204, 'DELETE', `/api/v1/notebooks/${notebook.id}`);
    await api.expectStatus(204, 'DELETE', `/api/v1/trash/notebook/${notebook.id}`);
    expect(await trash()).toEqual([]);
    expect(await api.tree()).toMatchObject({ notebooks: [], sections: [], pages: [] });
    // The tag itself stays.
    expect((await api.tree()).tags).toHaveLength(1);
  });

  it('clears the notebook’s last page when that page is deleted for good', async () => {
    const { page } = await createNotebookWithPage(api);
    await api.expectStatus(204, 'POST', `/api/v1/pages/${page.id}/opened`);
    await api.expectStatus(204, 'DELETE', `/api/v1/pages/${page.id}`);
    await api.expectStatus(204, 'DELETE', `/api/v1/trash/page/${page.id}`);
    expect((await api.tree()).notebooks[0]?.lastPageId).toBeNull();
  });

  it('only restores or deletes for good what is in the trash', async () => {
    const { page } = await createNotebookWithPage(api);
    expect((await api.send('POST', `/api/v1/trash/page/${page.id}/restore`)).statusCode).toBe(404);
    expect((await api.send('DELETE', `/api/v1/trash/page/${page.id}`)).statusCode).toBe(404);
    expect((await api.tree()).pages).toHaveLength(1);
  });

  it('refuses unknown kinds', async () => {
    expect((await api.send('POST', `/api/v1/trash/tag/${newId()}/restore`)).statusCode).toBe(400);
  });
});
