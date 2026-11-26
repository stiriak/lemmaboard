/**
 * Which open-source licences Lemmaboard accepts, and a small checker for
 * licence expressions such as "MIT", "(MIT OR Apache-2.0)" or "MIT AND ISC".
 *
 * Decision 2 in docs/phase-0-plan.md lists the accepted licences.
 */

/** Licences allowed for code that ships to users (Docker image, browser). */
export const RUNTIME_LICENCES: ReadonlySet<string> = new Set([
  'MIT',
  'ISC',
  'BSD-2-Clause',
  'BSD-3-Clause',
  '0BSD',
  'Apache-2.0',
  'Unlicense',
  'CC0-1.0',
  // Approved by the owner on 2026-11-26 for shipped code (Phase 1, commit 4): permissive like
  // MIT, with an explicit patent grant. Used by glob/minimatch/lru-cache (via @fastify/static).
  'BlueOak-1.0.0',
]);

/**
 * Extra licences allowed only for development tools (linting, testing, building).
 * Their code never ships to users. Each one needs the owner's approval.
 */
export const DEV_ONLY_LICENCES: ReadonlySet<string> = new Set([
  // lightningcss (used by Vite to process CSS while building): file-level copyleft,
  // compatible with AGPL. Only its output (our own CSS) ships, not its code.
  'MPL-2.0',
]);

/**
 * Packages whose licence field is missing or unusual, checked by hand.
 * Key: package name. Value: the licence we found and where.
 */
export const MANUAL_LICENCES: Readonly<Record<string, string>> = {};

/**
 * Returns true if the licence expression is acceptable with the given licences.
 * "A OR B" needs one of them, "A AND B" needs both (SPDX rules).
 */
export function isLicenceAllowed(expression: string, allowed: ReadonlySet<string>): boolean {
  const tokens = tokenize(expression);
  if (tokens.length === 0) return false;
  let position = 0;

  // A tiny recursive parser: OR binds weaker than AND, brackets group.
  function parseOr(): boolean {
    let result = parseAnd();
    while (tokens[position] === 'OR') {
      position++;
      const right = parseAnd();
      result = result || right;
    }
    return result;
  }

  function parseAnd(): boolean {
    let result = parseAtom();
    while (tokens[position] === 'AND') {
      position++;
      const right = parseAtom();
      result = result && right;
    }
    return result;
  }

  function parseAtom(): boolean {
    const token = tokens[position++];
    if (token === undefined) throw new Error(`Unexpected end of licence "${expression}"`);
    if (token === '(') {
      const inner = parseOr();
      if (tokens[position++] !== ')') throw new Error(`Missing ")" in licence "${expression}"`);
      return inner;
    }
    // "GPL-2.0 WITH Classpath-exception" is a different licence from "GPL-2.0":
    // keep it as one unknown name, so it is only allowed if listed exactly.
    if (tokens[position] === 'WITH') {
      const exception = tokens[position + 1] ?? '';
      position += 2;
      return allowed.has(`${token} WITH ${exception}`);
    }
    return allowed.has(token);
  }

  try {
    const result = parseOr();
    return position === tokens.length && result;
  } catch {
    return false; // An expression we cannot read is never allowed.
  }
}

function tokenize(expression: string): string[] {
  return expression
    .replace(/[()]/g, ' $& ')
    .split(/\s+/)
    .filter((token) => token !== '');
}
