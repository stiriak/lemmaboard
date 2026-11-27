import { compareSortKeys, sortKeysBetween } from '@lemmaboard/schema';
import { describe, expect, it } from 'vitest';
import { sortKeyForMove, targetIndexInSameList } from './moves.ts';

const keys = sortKeysBetween(null, null, 4);
const list = ['a', 'b', 'c', 'd'].map((id, i) => ({ id, sortKey: keys[i]! }));

/** The ids in order after giving `id` the new key. */
function orderAfter(id: string, sortKey: string): string[] {
  return list
    .map((item) => (item.id === id ? { ...item, sortKey } : item))
    .sort((x, y) => compareSortKeys(x.sortKey, y.sortKey))
    .map((item) => item.id);
}

describe('sortKeyForMove', () => {
  it.each([
    ['a', 0, ['a', 'b', 'c', 'd']],
    ['a', 2, ['b', 'c', 'a', 'd']],
    ['a', 3, ['b', 'c', 'd', 'a']],
    ['d', 0, ['d', 'a', 'b', 'c']],
    ['c', 1, ['a', 'c', 'b', 'd']],
  ])('moves %s to position %i', (id, index, expected) => {
    expect(orderAfter(id, sortKeyForMove(list, id, index))).toEqual(expected);
  });

  it('puts an item from another list at the given place', () => {
    const newcomer = { id: 'x', sortKey: 'zz' };
    const key = sortKeyForMove(list, newcomer.id, 1);
    expect(compareSortKeys(list[0]!.sortKey, key)).toBeLessThan(0);
    expect(compareSortKeys(key, list[1]!.sortKey)).toBeLessThan(0);
  });

  it('works on an empty list and clamps positions outside it', () => {
    expect(sortKeyForMove([], 'x', 0)).toBeTruthy();
    expect(orderAfter('a', sortKeyForMove(list, 'a', 99))).toEqual(['b', 'c', 'd', 'a']);
  });
});

describe('targetIndexInSameList', () => {
  it('moving down lands after the item dropped on, moving up before it', () => {
    expect(targetIndexInSameList(list, 'a', 'c')).toBe(2); // b c [a] d
    expect(targetIndexInSameList(list, 'd', 'b')).toBe(1); // a [d] b c
  });
});
