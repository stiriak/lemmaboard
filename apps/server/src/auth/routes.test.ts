import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sessions } from '../db/schema/index.ts';
import { ADMIN, createTestApp, sessionCookie } from '../testing/test-app.ts';
import { SESSION_DAYS, hashToken } from './sessions.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
let t: Awaited<ReturnType<typeof createTestApp>>;

beforeEach(async () => {
  t = await createTestApp();
});
afterEach(async () => {
  await t.close();
});

function me(session?: string) {
  return t.request({ method: 'GET', url: '/api/v1/auth/me', session });
}

function loginWith(email: string, password: string) {
  return t.request({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password } });
}

async function setExpiry(token: string, expiresAt: Date) {
  await t.db
    .update(sessions)
    .set({ expiresAt })
    .where(eq(sessions.tokenHash, hashToken(token)));
}

describe('login', () => {
  it('sets a secure session cookie and returns the user', async () => {
    const response = await loginWith(ADMIN.email, ADMIN.password);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ email: ADMIN.email, role: 'admin' });
    expect(response.json()).not.toHaveProperty('passwordHash');

    const cookie = sessionCookie(response)!;
    expect(cookie.httpOnly).toBe(true);
    expect(cookie.sameSite).toBe('Lax');
    expect(cookie.path).toBe('/');
    expect(cookie.secure).toBeFalsy(); // PUBLIC_BASE_URL is http:// in this test
    expect(cookie.value.length).toBeGreaterThanOrEqual(43); // 256 bits in base64url
  });

  it('marks the cookie Secure when Lemmaboard is served over HTTPS', async () => {
    const https = await createTestApp({ PUBLIC_BASE_URL: 'https://notes.example.org' });
    const response = await https.request({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: ADMIN,
    });
    expect(sessionCookie(response)?.secure).toBe(true);
    await https.close();
  });

  it('ignores upper case and spaces in the email', async () => {
    const response = await loginWith('  Admin@School.EXAMPLE ', ADMIN.password);
    expect(response.statusCode).toBe(200);
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const wrongPassword = await loginWith(ADMIN.email, 'wrong password');
    const unknownEmail = await loginWith('nobody@school.example', ADMIN.password);
    expect(wrongPassword.statusCode).toBe(401);
    expect(unknownEmail.statusCode).toBe(401);
    expect(unknownEmail.json().message).toBe(wrongPassword.json().message);
    expect(sessionCookie(wrongPassword)).toBeUndefined();
  });

  it('takes about as long for an unknown email as for a wrong password', async () => {
    // Without the dummy check, an unknown email would answer ~50 times faster.
    async function duration(email: string) {
      const start = performance.now();
      await loginWith(email, 'wrong password');
      return performance.now() - start;
    }
    await duration(ADMIN.email); // warm up
    const known: number[] = [];
    const unknown: number[] = [];
    for (let i = 0; i < 3; i++) {
      known.push(await duration(ADMIN.email));
      unknown.push(await duration('nobody@school.example'));
    }
    const median = (values: number[]) => [...values].sort((a, b) => a - b)[1]!;
    expect(median(unknown)).toBeGreaterThan(median(known) * 0.3);
  });

  it('stores only a hash of the token', async () => {
    const token = await t.login();
    const rows = await t.db.select().from(sessions);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.tokenHash).toBe(hashToken(token));
    expect(rows[0]!.tokenHash).not.toBe(token);
  });

  it('rejects a request body with missing fields', async () => {
    const response = await t.request({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: ADMIN.email },
    });
    expect(response.statusCode).toBe(400);
  });
});

describe('sessions', () => {
  it('/auth/me shows the logged-in user', async () => {
    const token = await t.login();
    const response = await me(token);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ email: ADMIN.email, displayName: 'admin' });
  });

  it('/auth/me is 401 without a cookie or with a made-up one', async () => {
    expect((await me()).statusCode).toBe(401);
    expect((await me('made-up-token')).statusCode).toBe(401);
  });

  it('an expired session no longer works', async () => {
    const token = await t.login();
    await setExpiry(token, new Date(Date.now() - 1000));
    const response = await me(token);
    expect(response.statusCode).toBe(401);
    expect(sessionCookie(response)?.value).toBe(''); // the stale cookie is removed
  });

  it('a deleted (revoked) session no longer works', async () => {
    const token = await t.login();
    await t.db.delete(sessions);
    expect((await me(token)).statusCode).toBe(401);
  });

  it('is extended while used, at most once a day', async () => {
    const token = await t.login();
    // Fresh session: used again right away, no new cookie needed.
    expect(sessionCookie(await me(token))).toBeUndefined();

    // Pretend the session was last extended 10 days ago.
    await setExpiry(token, new Date(Date.now() + (SESSION_DAYS - 10) * DAY_MS));
    const response = await me(token);
    expect(response.statusCode).toBe(200);
    const cookie = sessionCookie(response);
    expect(cookie?.value).toBe(token);

    const [row] = await t.db.select().from(sessions);
    const daysLeft = (row!.expiresAt.getTime() - Date.now()) / DAY_MS;
    expect(daysLeft).toBeGreaterThan(SESSION_DAYS - 0.01);
    expect(cookie?.expires?.getTime()).toBeCloseTo(row!.expiresAt.getTime(), -4);
  });
});

describe('logout', () => {
  it('ends the session and clears the cookie', async () => {
    const token = await t.login();
    const response = await t.request({
      method: 'POST',
      url: '/api/v1/auth/logout',
      session: token,
    });
    expect(response.statusCode).toBe(204);
    expect(sessionCookie(response)?.value).toBe('');
    expect((await me(token)).statusCode).toBe(401);
  });

  it('works even when not logged in', async () => {
    const response = await t.request({ method: 'POST', url: '/api/v1/auth/logout' });
    expect(response.statusCode).toBe(204);
  });

  it('only ends the own session, not other devices', async () => {
    const laptop = await t.login();
    const tablet = await t.login();
    await t.request({ method: 'POST', url: '/api/v1/auth/logout', session: laptop });
    expect((await me(tablet)).statusCode).toBe(200);
  });
});

describe('change password', () => {
  const newPassword = 'a much better passphrase';

  function changePassword(session: string, currentPassword: string, next = newPassword) {
    return t.request({
      method: 'POST',
      url: '/api/v1/auth/password',
      session,
      payload: { currentPassword, newPassword: next },
    });
  }

  it('changes the password and logs out other devices, but not this one', async () => {
    const laptop = await t.login();
    const tablet = await t.login();
    expect((await changePassword(laptop, ADMIN.password)).statusCode).toBe(204);

    expect((await me(laptop)).statusCode).toBe(200);
    expect((await me(tablet)).statusCode).toBe(401);
    expect((await loginWith(ADMIN.email, ADMIN.password)).statusCode).toBe(401);
    expect((await loginWith(ADMIN.email, newPassword)).statusCode).toBe(200);
  });

  it('refuses a wrong current password with 400 (still logged in)', async () => {
    const token = await t.login();
    const response = await changePassword(token, 'not my password');
    expect(response.statusCode).toBe(400);
    expect(response.json().message).toContain('current password');
    expect((await loginWith(ADMIN.email, ADMIN.password)).statusCode).toBe(200);
  });

  it('refuses a new password that is too short', async () => {
    const token = await t.login();
    const response = await changePassword(token, ADMIN.password, 'short');
    expect(response.statusCode).toBe(400);
    expect(response.body).toContain('at least 12 characters');
  });

  it('needs a login', async () => {
    const response = await t.request({
      method: 'POST',
      url: '/api/v1/auth/password',
      payload: { currentPassword: ADMIN.password, newPassword },
    });
    expect(response.statusCode).toBe(401);
  });
});
