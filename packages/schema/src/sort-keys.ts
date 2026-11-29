/**
 * Sort keys: short texts that put notebooks, sections and pages in order.
 *
 * Lists are sorted by their key. To move an item, it gets a new key that sorts *between*
 * its new neighbours (between "a0" and "a1" comes "a0V"), so only that one item changes.
 * The keys only use 0-9, A-Z and a-z and must be compared by their character codes
 * ("Z" before "a"), not alphabetically. The database columns use `COLLATE "C"` for that.
 */
import { generateKeyBetween, generateNKeysBetween } from 'fractional-indexing';
import { z } from 'zod';

export const sortKeySchema = z
  .string()
  .min(2)
  .max(200)
  .regex(/^[0-9A-Za-z]+$/, 'may only contain letters and digits')
  .refine(isValidSortKey, 'is not a valid sort key');

/**
 * Whether a key follows the rules of the keys we make. The first letter tells how long the
 * whole-number part is ("a0" has 2 characters, "b00" 3, ...), and a key may not end in "0" after
 * that part. A key that breaks these rules was stored once (by a test) and then no key could be
 * made after it, so creating notebooks failed: such keys are refused instead.
 */
export function isValidSortKey(key: string): boolean {
  try {
    generateKeyBetween(key, null); // checks the key, and throws if it breaks the rules
    return true;
  } catch {
    return false;
  }
}

export type SortKey = z.infer<typeof sortKeySchema>;

/**
 * A key between two neighbours. `null` means "no neighbour on that side":
 * `sortKeyBetween(null, null)` for the first item of an empty list,
 * `sortKeyBetween(last, null)` to add at the end.
 */
export function sortKeyBetween(before: string | null, after: string | null): SortKey {
  return generateKeyBetween(before, after);
}

/** `count` keys in order, all between the two neighbours (e.g. for several new items at once). */
export function sortKeysBetween(
  before: string | null,
  after: string | null,
  count: number,
): SortKey[] {
  return generateNKeysBetween(before, after, count);
}

/** Compares two keys by character code, for `list.sort(...)`. Never use `localeCompare` here. */
export function compareSortKeys(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}
