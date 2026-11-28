import { describe, expect, it } from 'vitest';
import type { Stroke } from './elements.ts';
import { emptyPageContent } from './page-content.ts';
import { applyPageChanges } from './page-changes.ts';

function stroke(id: string): Stroke {
  return {
    id,
    type: 'stroke',
    z: 'a0',
    tool: 'pen',
    colour: 'okabe:blue',
    width: 0.6,
    pressure: true,
    points: [[1, 2, 0.5]],
  };
}

const A = '0193a1b2-c3d4-7e5f-8a9b-00000000000a';
const B = '0193a1b2-c3d4-7e5f-8a9b-00000000000b';

describe('applyPageChanges', () => {
  it('adds and removes elements, keeping the order of the others', () => {
    const page = applyPageChanges(emptyPageContent(), [
      { op: 'add', element: stroke(A) },
      { op: 'add', element: stroke(B) },
    ]);
    expect(page.elements.map((e) => e.id)).toEqual([A, B]);
    expect(applyPageChanges(page, [{ op: 'remove', id: A }]).elements.map((e) => e.id)).toEqual([
      B,
    ]);
  });

  it('can repeat changes safely (a request sent twice)', () => {
    const changes = [{ op: 'add', element: stroke(A) }] as const;
    const once = applyPageChanges(emptyPageContent(), changes);
    expect(applyPageChanges(once, changes)).toEqual(once);
    const removed = applyPageChanges(once, [{ op: 'remove', id: A }]);
    expect(applyPageChanges(removed, [{ op: 'remove', id: A }])).toEqual(removed);
  });

  it('adds a removed element again (redo after undo)', () => {
    const removed = applyPageChanges(emptyPageContent(), [
      { op: 'add', element: stroke(A) },
      { op: 'remove', id: A },
      { op: 'add', element: stroke(A) },
    ]);
    expect(removed.elements).toHaveLength(1);
  });

  it('replaces an element in its place, and only if it is still there', () => {
    const page = applyPageChanges(emptyPageContent(), [
      { op: 'add', element: stroke(A) },
      { op: 'add', element: stroke(B) },
    ]);
    const moved = { ...stroke(A), points: [[5, 6, 0.5]] as Stroke['points'] };
    const replaced = applyPageChanges(page, [{ op: 'replace', element: moved }]);
    expect(replaced.elements).toEqual([moved, stroke(B)]);
    // Repeating it changes nothing more.
    expect(applyPageChanges(replaced, [{ op: 'replace', element: moved }])).toEqual(replaced);
    // Erased meanwhile (e.g. on another device): it stays erased.
    const erased = applyPageChanges(page, [{ op: 'remove', id: A }]);
    expect(applyPageChanges(erased, [{ op: 'replace', element: moved }]).elements).toEqual([
      stroke(B),
    ]);
  });

  it('does not change the content it was given', () => {
    const page = emptyPageContent();
    applyPageChanges(page, [{ op: 'add', element: stroke(A) }]);
    expect(page.elements).toHaveLength(0);
  });
});
