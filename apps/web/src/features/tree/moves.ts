/**
 * Moving things in a list (drag and drop): the new sort key for an item dropped at a position.
 */
import { sortKeyBetween } from '@lemmaboard/schema';

/**
 * The sort key that puts an item at `targetIndex` of `list` (the list in its current order;
 * it may contain the item itself, which is left out first). `targetIndex` is the position in
 * the list as it will be afterwards, so 0 = first and list length = last.
 */
export function sortKeyForMove(
  list: readonly { id: string; sortKey: string }[],
  movedId: string,
  targetIndex: number,
): string {
  const others = list.filter((item) => item.id !== movedId);
  const index = Math.max(0, Math.min(targetIndex, others.length));
  const before = others[index - 1]?.sortKey ?? null;
  const after = others[index]?.sortKey ?? null;
  return sortKeyBetween(before, after);
}

/**
 * Where an item lands when it is dropped on another item of the same list: dnd-kit's
 * "sortable" lists put it at the other item's position (moving down: after it, up: before it).
 */
export function targetIndexInSameList(
  list: readonly { id: string }[],
  movedId: string,
  overId: string,
): number {
  const others = list.filter((item) => item.id !== movedId);
  const overIndex = others.findIndex((item) => item.id === overId);
  const from = list.findIndex((item) => item.id === movedId);
  const to = list.findIndex((item) => item.id === overId);
  return from < to ? overIndex + 1 : overIndex;
}
