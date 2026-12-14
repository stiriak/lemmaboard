import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { appFiles, appVersion } from './service-worker-build.ts';

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'lemmaboard-sw-'));
  await mkdir(join(dir, 'assets'));
  await writeFile(join(dir, 'index.html'), '<html>');
  await writeFile(join(dir, 'assets', 'index-abc.js'), 'console.log(1)');
  await writeFile(join(dir, 'assets', 'index-abc.js.map'), '{}');
  await writeFile(join(dir, 'sw.js'), 'old worker');
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('service worker build', () => {
  it('lists the app files as addresses, without the worker and source maps', async () => {
    expect(await appFiles(dir)).toEqual(['/assets/index-abc.js', '/index.html']);
  });

  it('gives a new version when any file changes, and the same one otherwise', async () => {
    const files = await appFiles(dir);
    const first = await appVersion(dir, files);
    expect(await appVersion(dir, files)).toBe(first);
    await writeFile(join(dir, 'index.html'), '<html lang="en">');
    expect(await appVersion(dir, files)).not.toBe(first);
  });
});
