import { describe, expect, it } from 'vitest';
import { appCacheName, handling, isOldAppCache } from './rules.ts';

const ORIGIN = 'https://notes.school.example';
const get = (path: string, mode = 'cors') => ({ method: 'GET', url: ORIGIN + path, mode });

describe('service worker rules', () => {
  it('answers opening any app address with the app itself', () => {
    expect(handling(get('/page/123', 'navigate'), ORIGIN)).toBe('app-page');
    expect(handling(get('/', 'navigate'), ORIGIN)).toBe('app-page');
  });

  it("answers the app's own files from its cache", () => {
    expect(handling(get('/assets/index-abc.js'), ORIGIN)).toBe('app-file');
    expect(handling(get('/brand/favicon.ico', 'no-cors'), ORIGIN)).toBe('app-file');
  });

  it('never touches the API, other sites or anything but reading', () => {
    expect(handling(get('/api/v1/pages/1'), ORIGIN)).toBe('pass');
    expect(handling(get('/api/v1/tree', 'navigate'), ORIGIN)).toBe('pass');
    expect(handling({ ...get('/assets/x.js'), method: 'POST' }, ORIGIN)).toBe('pass');
    expect(
      handling({ method: 'GET', url: 'https://elsewhere.example/x.js', mode: 'cors' }, ORIGIN),
    ).toBe('pass');
  });

  it('finds the caches of earlier versions', () => {
    const current = appCacheName('new');
    expect(isOldAppCache(appCacheName('old'), current)).toBe(true);
    expect(isOldAppCache(current, current)).toBe(false);
    expect(isOldAppCache('something-else', current)).toBe(false);
  });
});
