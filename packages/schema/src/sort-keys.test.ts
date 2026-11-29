import { describe, expect, it } from 'vitest';
import { compareSortKeys, sortKeyBetween, sortKeySchema, sortKeysBetween } from './sort-keys.ts';

describe('sort keys', () => {
  it('makes a first key and keys at the start, end and in between', () => {
    const first = sortKeyBetween(null, null);
    const later = sortKeyBetween(first, null);
    const earlier = sortKeyBetween(null, first);
    const middle = sortKeyBetween(first, later);
    expect([later, middle, first, earlier].sort(compareSortKeys)).toEqual([
      earlier,
      first,
      middle,
      later,
    ]);
  });

  it('stays sorted when items are inserted at random places many times', () => {
    const keys = [sortKeyBetween(null, null)];
    // A fixed pseudo-random sequence, so the test always does the same thing.
    let seed = 42;
    const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let i = 0; i < 500; i++) {
      const position = Math.floor(random() * (keys.length + 1));
      const key = sortKeyBetween(keys[position - 1] ?? null, keys[position] ?? null);
      keys.splice(position, 0, key);
    }
    expect([...keys].sort(compareSortKeys)).toEqual(keys);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) expect(sortKeySchema.safeParse(key).success).toBe(true);
  });

  it('keeps keys short when always inserting between the same two neighbours', () => {
    let low = sortKeyBetween(null, null);
    const high = sortKeyBetween(low, null);
    for (let i = 0; i < 100; i++) low = sortKeyBetween(low, high);
    expect(low.length).toBeLessThan(120);
  });

  it('makes several keys at once, in order', () => {
    const keys = sortKeysBetween(null, null, 5);
    expect(keys).toHaveLength(5);
    expect([...keys].sort(compareSortKeys)).toEqual(keys);
  });

  it('compares by character code, so upper case sorts before lower case', () => {
    expect(compareSortKeys('Zz', 'a0')).toBeLessThan(0);
    expect(compareSortKeys('a0', 'a0')).toBe(0);
  });

  it('rejects keys with other characters', () => {
    expect(sortKeySchema.safeParse('a 0').success).toBe(false);
    expect(sortKeySchema.safeParse('').success).toBe(false);
  });

  it('rejects keys that break the rules, so a key can always be made after any stored one', () => {
    for (const key of ['a0', 'a0V', 'b00', 'Zz', 'a1V5']) {
      expect(sortKeySchema.safeParse(key).success).toBe(true);
    }
    // "t" promises 21 characters; "a" 2; a key may not end in "0" after its whole-number part.
    for (const key of ['t0', 'a', 'a00', 'b0']) {
      expect(sortKeySchema.safeParse(key).success).toBe(false);
    }
  });
});
