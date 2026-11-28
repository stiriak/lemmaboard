import { newId, type Page, type Stroke } from '@lemmaboard/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { apiAs, createNotebookWithPage, type Api } from '../testing/organisation-helpers.ts';
import { createTestApp } from '../testing/test-app.ts';

let t: Awaited<ReturnType<typeof createTestApp>>;
let api: Api;
let pageId: string;

beforeEach(async () => {
  t = await createTestApp();
  api = apiAs(t, await t.login());
  pageId = (await createNotebookWithPage(api)).page.id;
});
afterEach(async () => {
  await t.close();
});

function stroke(fields: Partial<Stroke> = {}): Stroke {
  return {
    id: newId(),
    type: 'stroke',
    z: 'a0',
    tool: 'pen',
    colour: 'okabe:blue',
    width: 0.6,
    pressure: true,
    points: [
      [10, 20, 0.4],
      [12, 21, 0.6],
    ],
    ...fields,
  };
}

const changes = (body: object) =>
  api.expectStatus<{ revision: number }>(200, 'POST', `/api/v1/pages/${pageId}/changes`, body);
const openPage = () => api.expectStatus<Page>(200, 'GET', `/api/v1/pages/${pageId}`);

describe('page changes', () => {
  it('add strokes, which are there when the page is opened again', async () => {
    const a = stroke();
    const b = stroke({ colour: 'okabe:black', pressure: false });
    expect(await changes({ changes: [{ op: 'add', element: a }] })).toEqual({ revision: 2 });
    expect(await changes({ changes: [{ op: 'add', element: b }] })).toEqual({ revision: 3 });
    const page = await openPage();
    expect(page.content.elements).toEqual([a, b]);
    expect(page.revision).toBe(3);
  });

  it('remove strokes (undo) and add them again (redo)', async () => {
    const a = stroke();
    await changes({ changes: [{ op: 'add', element: a }] });
    await changes({ changes: [{ op: 'remove', id: a.id }] });
    expect((await openPage()).content.elements).toEqual([]);
    await changes({ changes: [{ op: 'add', element: a }] });
    expect((await openPage()).content.elements).toEqual([a]);
  });

  it('replace a stroke (moved with the lasso), and an erase in one go', async () => {
    const a = stroke();
    const b = stroke();
    await changes({
      changes: [
        { op: 'add', element: a },
        { op: 'add', element: b },
      ],
    });
    const moved = { ...a, points: [[30, 40, 0.5]] as Stroke['points'] };
    // Erasing part of b: b goes, its piece arrives, in one request.
    const piece = { ...b, id: newId(), points: [b.points[0]!] };
    await changes({
      changes: [
        { op: 'replace', element: moved },
        { op: 'remove', id: b.id },
        { op: 'add', element: piece },
      ],
    });
    expect((await openPage()).content.elements).toEqual([moved, piece]);
  });

  it('are harmless when sent twice (a retry after a network error)', async () => {
    const body = { changes: [{ op: 'add', element: stroke() }] };
    await changes(body);
    await changes(body);
    expect((await openPage()).content.elements).toHaveLength(1);
  });

  it('from two devices at the same time are both kept', async () => {
    const strokes = Array.from({ length: 10 }, () => stroke());
    await Promise.all(strokes.map((s) => changes({ changes: [{ op: 'add', element: s }] })));
    const page = await openPage();
    expect(page.content.elements).toHaveLength(10);
    expect(page.revision).toBe(11);
  });

  it.each([
    ['no changes', { changes: [] }],
    ['an invalid stroke', { changes: [{ op: 'add', element: { ...stroke(), points: [] } }] }],
    ['an unknown change', { changes: [{ op: 'replace', id: newId() }] }],
  ])('refuse %s and change nothing', async (_name, body) => {
    const response = await api.send('POST', `/api/v1/pages/${pageId}/changes`, body);
    expect(response.statusCode).toBe(400);
    expect((await openPage()).revision).toBe(1);
  });

  it('accept a long stroke (more than 1 MB of changes in one request)', async () => {
    const points = Array.from({ length: 10_000 }, (_, i): [number, number, number] => [
      12345.678 + i,
      -23456.789,
      0.123,
    ]);
    const body = {
      changes: Array.from({ length: 5 }, () => ({ op: 'add', element: stroke({ points }) })),
    };
    expect(JSON.stringify(body).length).toBeGreaterThan(1024 * 1024);
    await changes(body);
  });

  it('are refused for a page in the trash', async () => {
    await api.expectStatus(204, 'DELETE', `/api/v1/pages/${pageId}`);
    const response = await api.send('POST', `/api/v1/pages/${pageId}/changes`, {
      changes: [{ op: 'add', element: stroke() }],
    });
    expect(response.statusCode).toBe(404);
  });
});
