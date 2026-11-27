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
  .regex(/^[0-9A-Za-z]+$/, 'may only contain letters and digits');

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
