/**
 * Password hashing with Argon2id, the current recommendation for passwords.
 *
 * A hash is a one-way scramble: from the hash nobody can get the password back, but
 * we can check whether a typed password gives the same hash. Argon2 is deliberately
 * slow and memory-hungry, so guessing millions of passwords from a stolen database
 * is impractical. The library's defaults match the OWASP recommendation.
 */
import { hash, verify } from '@node-rs/argon2';

export function hashPassword(password: string): Promise<string> {
  return hash(password);
}

/** True if the password matches the hash. A broken or empty hash counts as "no match". */
export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

// A hash of a random password that nobody knows, created once on first use.
let dummyHash: Promise<string> | undefined;

/**
 * Does the same slow work as verifyPassword, for logins with an unknown email.
 * Without it, "unknown email" would answer much faster than "wrong password",
 * and an attacker could find out which emails have an account by timing the answers.
 */
export async function verifyAgainstDummy(password: string): Promise<false> {
  dummyHash ??= hashPassword(crypto.randomUUID());
  await verifyPassword(await dummyHash, password);
  return false;
}
