import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ADMIN, createTestApp } from './testing/test-app.ts';

let t: Awaited<ReturnType<typeof createTestApp>>;

beforeEach(async () => {
  t = await createTestApp();
});
afterEach(async () => {
  await t.close();
});

function login(headers: Record<string, string> = {}, password = ADMIN.password) {
  return t.request({
    method: 'POST',
    url: '/api/v1/auth/login',
    payload: { email: ADMIN.email, password },
    headers,
  });
}

describe('Origin check', () => {
  it('refuses requests that change data from another website', async () => {
    const response = await login({ origin: 'https://evil.example' });
    expect(response.statusCode).toBe(403);
    expect(response.json().message).toContain('PUBLIC_BASE_URL');
  });

  it('refuses such requests without an Origin header', async () => {
    const response = await t.app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: ADMIN,
    });
    expect(response.statusCode).toBe(403);
  });

  it('allows reading requests from anywhere (they change nothing)', async () => {
    const response = await t.app.inject({ method: 'GET', url: '/api/health' });
    expect(response.statusCode).toBe(200);
  });

  it('allows requests from our own address', async () => {
    expect((await login()).statusCode).toBe(200);
  });
});

describe('login throttling', () => {
  it('allows 10 attempts per minute per IP address, then answers 429', async () => {
    for (let attempt = 1; attempt <= 10; attempt++) {
      expect((await login({}, 'wrong password')).statusCode).toBe(401);
    }
    const blocked = await login(); // even the right password is refused now
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json().message).toContain('Too many attempts');
  });

  it('counts each IP address separately', async () => {
    for (let attempt = 1; attempt <= 10; attempt++) {
      await t.request({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { email: ADMIN.email, password: 'wrong password' },
        remoteAddress: '10.0.0.1',
      });
    }
    const other = await t.request({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: ADMIN,
      remoteAddress: '10.0.0.2',
    });
    expect(other.statusCode).toBe(200);
  });

  it('does not limit other routes such as the health check', async () => {
    for (let attempt = 1; attempt <= 15; attempt++) {
      expect((await t.app.inject({ method: 'GET', url: '/api/health' })).statusCode).not.toBe(429);
    }
  });
});

describe('security headers', () => {
  it('sends a Content-Security-Policy that only allows our own files', async () => {
    const response = await t.app.inject({ method: 'GET', url: '/api/health' });
    const csp = String(response.headers['content-security-policy']);
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain('https:');
    expect(csp).not.toContain('upgrade-insecure-requests'); // http:// in this test
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['strict-transport-security']).toBeUndefined();
  });

  it('asks for HTTPS only when Lemmaboard is served over HTTPS', async () => {
    const https = await createTestApp({ PUBLIC_BASE_URL: 'https://notes.example.org' });
    const response = await https.app.inject({ method: 'GET', url: '/api/health' });
    expect(String(response.headers['content-security-policy'])).toContain(
      'upgrade-insecure-requests',
    );
    expect(response.headers['strict-transport-security']).toBeDefined();
    await https.close();
  });
});
