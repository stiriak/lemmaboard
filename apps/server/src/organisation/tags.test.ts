import { newId, type PageSummary } from '@lemmaboard/schema';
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

describe('tags', () => {
  it('are created and listed by name', async () => {
    const b = await api.createTag('Homework');
    const a = await api.createTag('Exam');
    expect((await api.tree()).tags).toEqual([a, b]);
  });

  it('must have unique names, ignoring upper/lower case', async () => {
    await api.createTag('Homework');
    const response = await api.send('POST', '/api/v1/tags', {
      id: newId(),
      name: 'HOMEWORK',
      colour: 'okabe:blue',
    });
    expect(response.statusCode).toBe(409);
  });

  it('can be renamed (also to a different case of their own name) but not to another tag’s name', async () => {
    const homework = await api.createTag('Homework');
    await api.createTag('Exam');
    const url = `/api/v1/tags/${homework.id}`;
    expect(await api.expectStatus(200, 'PATCH', url, { name: 'HOMEWORK' })).toMatchObject({
      name: 'HOMEWORK',
    });
    expect((await api.send('PATCH', url, { name: 'exam' })).statusCode).toBe(409);
  });

  it('are put on pages, sorted by name, and replaced as a whole', async () => {
    const { page } = await createNotebookWithPage(api);
    const homework = await api.createTag('Homework');
    const exam = await api.createTag('Exam');
    const url = `/api/v1/pages/${page.id}/tags`;
    const tagged = await api.expectStatus<PageSummary>(200, 'PUT', url, {
      tagIds: [homework.id, exam.id, exam.id],
    });
    expect(tagged.tagIds).toEqual([exam.id, homework.id]);
    expect((await api.tree()).pages[0]?.tagIds).toEqual([exam.id, homework.id]);
    const fewer = await api.expectStatus<PageSummary>(200, 'PUT', url, { tagIds: [homework.id] });
    expect(fewer.tagIds).toEqual([homework.id]);
  });

  it('cannot be unknown', async () => {
    const { page } = await createNotebookWithPage(api);
    const response = await api.send('PUT', `/api/v1/pages/${page.id}/tags`, { tagIds: [newId()] });
    expect(response.statusCode).toBe(400);
  });

  it('disappear from pages when deleted', async () => {
    const { page } = await createNotebookWithPage(api);
    const homework = await api.createTag('Homework');
    await api.expectStatus(200, 'PUT', `/api/v1/pages/${page.id}/tags`, { tagIds: [homework.id] });
    await api.expectStatus(204, 'DELETE', `/api/v1/tags/${homework.id}`);
    const tree = await api.tree();
    expect(tree.tags).toEqual([]);
    expect(tree.pages[0]?.tagIds).toEqual([]);
  });
});
