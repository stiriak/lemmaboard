/**
 * Login sessions: a random token in an httpOnly cookie, its SHA-256 hash in the database.
 *
 * Why not JWT? A JWT cannot be cancelled before it expires without extra machinery;
 * a session row can simply be deleted (logout, password change).
 */
import { createHash, randomBytes } from 'node:crypto';
import { newId, type CurrentUser } from '@lemmaboard/schema';
import { and, eq, gt, lte, ne } from 'drizzle-orm';
import type { Config } from '../config.ts';
import type { Db } from '../db/database.ts';
import { sessions, users } from '../db/schema/index.ts';

export const SESSION_COOKIE = 'lemmaboard_session';
const DAY_MS = 24 * 60 * 60 * 1000;
/** A session ends after this many days without use. */
export const SESSION_DAYS = 30;
/** Extend a session at most once a day, so a normal request does not write to the database. */
const EXTEND_AFTER_MS = DAY_MS;

/** The hash we store. SHA-256 is enough here (unlike for passwords): the token is random, 256 bits. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function newExpiry(now: Date): Date {
  return new Date(now.getTime() + SESSION_DAYS * DAY_MS);
}

export interface NewSession {
  /** The secret that goes into the cookie. Never stored. */
  token: string;
  expiresAt: Date;
}

export async function createSession(
  db: Db,
  userId: string,
  userAgent: string | undefined,
): Promise<NewSession> {
  const now = new Date();
  const token = randomBytes(32).toString('base64url');
  const expiresAt = newExpiry(now);
  // Tidy up: remove this user's expired sessions while we are here.
  await db.delete(sessions).where(and(eq(sessions.userId, userId), lte(sessions.expiresAt, now)));
  await db.insert(sessions).values({
    id: newId(),
    tokenHash: hashToken(token),
    userId,
    expiresAt,
    userAgent: userAgent?.slice(0, 500),
  });
  return { token, expiresAt };
}

export interface FoundSession {
  sessionId: string;
  user: CurrentUser;
  organisationId: string;
  /** Set when the session was just extended: the cookie must be sent again with this date. */
  extendedUntil: Date | null;
}

/** Finds the valid session for a cookie token, extending it if it is used. */
export async function findSession(db: Db, token: string): Promise<FoundSession | null> {
  const now = new Date();
  const [row] = await db
    .select({
      sessionId: sessions.id,
      expiresAt: sessions.expiresAt,
      organisationId: users.organisationId,
      user: {
        id: users.id,
        email: users.email,
        displayName: users.displayName,
        role: users.role,
      },
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, now)))
    .limit(1);
  if (!row) return null;

  let extendedUntil: Date | null = null;
  const fullExpiry = newExpiry(now);
  if (fullExpiry.getTime() - row.expiresAt.getTime() > EXTEND_AFTER_MS) {
    await db.update(sessions).set({ expiresAt: fullExpiry }).where(eq(sessions.id, row.sessionId));
    extendedUntil = fullExpiry;
  }
  return {
    sessionId: row.sessionId,
    user: row.user,
    organisationId: row.organisationId,
    extendedUntil,
  };
}

export async function deleteSessionByToken(db: Db, token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}

/** Logs a user out everywhere except the current browser (after a password change). */
export async function deleteOtherSessions(
  db: Db,
  userId: string,
  keepSessionId: string,
): Promise<void> {
  await db.delete(sessions).where(and(eq(sessions.userId, userId), ne(sessions.id, keepSessionId)));
}

/**
 * Cookie settings. httpOnly: page scripts cannot read the token. SameSite=Lax: other
 * sites cannot send it along with their requests. Secure: only over HTTPS (when used).
 */
export function sessionCookieOptions(config: Config, expiresAt?: Date) {
  return {
    path: '/',
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: config.publicBaseUrl.startsWith('https://'),
    ...(expiresAt ? { expires: expiresAt } : {}),
  };
}
