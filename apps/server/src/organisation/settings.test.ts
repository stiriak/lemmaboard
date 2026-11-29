import { STANDARD_TOOLS, defaultLayout } from '@lemmaboard/schema';
import { users } from '../db/schema/index.ts';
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

  it('keep the tools next to the shared layout, and drop the old default pen', async () => {
    const layout = defaultLayout(true);
    const { savedAt } = await api.expectStatus<{ savedAt: string }>(
      200,
      'PUT',
      '/api/v1/settings/shared-layout',
      { layout },
    );
    // Saved before Phase 3b step 5: the old default pen is still shown (the browser takes it
    // over into the tools once).
    const pen = { colour: 'okabe:blue', width: 0.45 };
    const [row] = await t.db.select({ settings: users.settings }).from(users);
    await t.db.update(users).set({ settings: { ...(row!.settings as object), pen } });
    expect(await api.expectStatus(200, 'GET', '/api/v1/settings')).toMatchObject({ pen });

    const tools = {
      ...STANDARD_TOOLS,
      pen: {
        ...STANDARD_TOOLS.pen,
        colours: ['okabe:blue', 'custom:#1f6f8b'],
        colour: 'okabe:blue',
      },
    };
    expect(await api.expectStatus(200, 'PUT', '/api/v1/settings/tools', tools)).toEqual(tools);
    expect(await api.expectStatus(200, 'GET', '/api/v1/settings')).toEqual({
      sharedLayout: { layout, savedAt },
      tools,
    });
  });

  it.each([
    ['a pen width above 3 mm', { pen: { ...STANDARD_TOOLS.pen, widths: [0.35, 0.6, 5] } }],
    ['an unknown colour', { pen: { ...STANDARD_TOOLS.pen, colours: ['gold'] } }],
    ['no colour slot', { highlighter: { ...STANDARD_TOOLS.highlighter, colours: [] } }],
    ['an unknown eraser size', { eraser: { ...STANDARD_TOOLS.eraser, size: 'huge' } }],
  ])('refuse tools with %s', async (_name, change) => {
    const tools = { ...STANDARD_TOOLS, ...change };
    expect((await api.send('PUT', '/api/v1/settings/tools', tools)).statusCode).toBe(400);
  });
});
