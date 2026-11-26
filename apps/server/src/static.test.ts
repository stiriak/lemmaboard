import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from './testing/test-app.ts';

let webDir: string;
let t: Awaited<ReturnType<typeof createTestApp>>;

beforeEach(async () => {
  // A tiny stand-in for the built web app.
  webDir = await mkdtemp(join(tmpdir(), 'lemmaboard-web-'));
  await mkdir(join(webDir, 'assets'));
  await writeFile(join(webDir, 'index.html'), '<!doctype html><title>Lemmaboard</title>');
  await writeFile(join(webDir, 'assets', 'index-abc123.js'), 'console.log(1)');
  await writeFile(join(webDir, 'theme-init.js'), '/* theme */');
  t = await createTestApp({ WEB_DIR: webDir });
});

afterEach(async () => {
  await t.close();
  await rm(webDir, { recursive: true, force: true });
});

const html = { accept: 'text/html,application/xhtml+xml' };

describe('serving the web app', () => {
  it('serves index.html at / and checks it for updates on every visit', async () => {
    const response = await t.app.inject({ method: 'GET', url: '/', headers: html });
    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('<title>Lemmaboard</title>');
    expect(response.headers['cache-control']).toBe('no-cache');
  });

  it('lets browsers keep hashed files from assets/ for a long time', async () => {
    const response = await t.app.inject({ method: 'GET', url: '/assets/index-abc123.js' });
    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toContain('immutable');
  });

  it('does not keep files outside assets/ for long', async () => {
    const response = await t.app.inject({ method: 'GET', url: '/theme-init.js' });
    expect(response.headers['cache-control']).toBe('no-cache');
  });

  it('answers app addresses with index.html, so reloading any screen works', async () => {
    const response = await t.app.inject({
      method: 'GET',
      url: '/settings/password',
      headers: html,
    });
    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('<title>Lemmaboard</title>');
  });

  it('answers unknown API addresses with a JSON 404, not the app', async () => {
    const response = await t.app.inject({ method: 'GET', url: '/api/v1/nothing', headers: html });
    expect(response.statusCode).toBe(404);
    expect(response.json().message).toBe('Not found.');
  });

  it('answers a missing file (not a page) with 404', async () => {
    const response = await t.app.inject({ method: 'GET', url: '/assets/missing.js' });
    expect(response.statusCode).toBe(404);
  });

  it('still serves the API when there is no web app', async () => {
    const apiOnly = await createTestApp({ WEB_DIR: join(webDir, 'missing') });
    const response = await apiOnly.app.inject({ method: 'GET', url: '/api/health' });
    expect(response.statusCode).toBe(200);
    await apiOnly.close();
  });
});
