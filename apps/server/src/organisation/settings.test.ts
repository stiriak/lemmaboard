import { defaultLayout } from '@lemmaboard/schema';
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

describe('settings', () => {
  it('start empty', async () => {
    expect(await api.expectStatus(200, 'GET', '/api/v1/settings')).toEqual({});
  });

  it('keep the layout for all devices, with the server’s time', async () => {
    const layout = { ...defaultLayout(true), side: 'right', handedness: 'left' };
    const before = Date.now();
    const saved = await api.expectStatus<{ savedAt: string }>(
      200,
      'PUT',
      '/api/v1/settings/shared-layout',
      { layout },
    );
    expect(Date.parse(saved.savedAt)).toBeGreaterThanOrEqual(before - 1000);
    expect(await api.expectStatus(200, 'GET', '/api/v1/settings')).toEqual({
      sharedLayout: { layout, savedAt: saved.savedAt },
    });
  });

  it('refuse an invalid layout', async () => {
    const response = await api.send('PUT', '/api/v1/settings/shared-layout', {
      layout: { ...defaultLayout(true), side: 'top' },
    });
    expect(response.statusCode).toBe(400);
  });

  it('keep the default pen next to the shared layout', async () => {
    const layout = defaultLayout(true);
    const { savedAt } = await api.expectStatus<{ savedAt: string }>(
      200,
      'PUT',
      '/api/v1/settings/shared-layout',
      { layout },
    );
    const pen = { colour: 'okabe:blue', width: 0.45 };
    expect(await api.expectStatus(200, 'PUT', '/api/v1/settings/pen', pen)).toEqual(pen);
    expect(await api.expectStatus(200, 'GET', '/api/v1/settings')).toEqual({
      sharedLayout: { layout, savedAt },
      pen,
    });
  });

  it.each([
    ['a width above 3 mm', { colour: 'okabe:blue', width: 5 }],
    ['an unknown colour', { colour: 'gold', width: 0.6 }],
  ])('refuse a default pen with %s', async (_name, pen) => {
    expect((await api.send('PUT', '/api/v1/settings/pen', pen)).statusCode).toBe(400);
  });
});
