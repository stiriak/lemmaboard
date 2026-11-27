/**
 * Drag and drop of sections and pages inside a notebook, for both layouts:
 *  - a section dropped on another section (or a tab) takes its place;
 *  - a page dropped on another page takes its place, also in another section;
 *  - a page dropped on a section's name (or tab) goes to the end of that section.
 *
 * Draggable things get IDs like "section:<id>" and "page:<id>", so one handler can tell them apart.
 */
import {
  closestCenter,
  pointerWithin,
  type CollisionDetection,
  type DragEndEvent,
} from '@dnd-kit/core';
import type { Tree } from '@lemmaboard/schema';
import { markJustMoved } from '../../shared/justMoved.ts';
import { useUpdatePage, useUpdateSection } from '../tree/actions.ts';
import { sortKeyForMove, targetIndexInSameList } from '../tree/moves.ts';
import { pagesOf, pageTitle, sectionsOf } from '../tree/useTree.ts';

export const sectionDragId = (id: string) => `section:${id}`;
export const pageDragId = (id: string) => `page:${id}`;

function parse(
  dragId: string | number | undefined,
): { kind: 'section' | 'page'; id: string } | null {
  const match = /^(section|page):(.+)$/.exec(String(dragId ?? ''));
  return match ? { kind: match[1] as 'section' | 'page', id: match[2]! } : null;
}

/**
 * Which item the dragged one is "over". dnd-kit's default picks what it overlaps most, which for a
 * page is often its own (big) section. Instead, with a pointer (pen, finger, mouse):
 *  - a page: the page under the pointer, else the section under the pointer;
 *  - a section: the section under the pointer;
 *  - nothing under the pointer (e.g. over the note): no target, so the drop changes nothing.
 * The keyboard has no pointer, so it gets the nearest item of the same kind.
 */
export const treeCollisions: CollisionDetection = (args) => {
  const draggingSection = String(args.active.id).startsWith('section:');
  const ofKind = (kind: string) => (collision: { id: string | number }) =>
    String(collision.id).startsWith(kind);

  if (!args.pointerCoordinates) {
    const kind = draggingSection ? 'section:' : 'page:';
    return closestCenter({
      ...args,
      droppableContainers: args.droppableContainers.filter(ofKind(kind)),
    });
  }
  const under = pointerWithin(args);
  const pages = under.filter(ofKind('page:'));
  const sections = under.filter(ofKind('section:'));
  if (draggingSection) return sections;
  return pages.length > 0 ? pages : sections;
};

export function useTreeDrag(tree: Tree | undefined, notebookId: string) {
  const updateSection = useUpdateSection();
  const updatePage = useUpdatePage();

  function onDragEnd(event: DragEndEvent) {
    const active = parse(event.active.id);
    const over = parse(event.over?.id);
    if (!tree || !active || !over || (active.kind === over.kind && active.id === over.id)) return;

    if (active.kind === 'section') {
      const sections = sectionsOf(tree, notebookId);
      // Dropped on a page: take the place of that page's section.
      const overSectionId =
        over.kind === 'section' ? over.id : tree.pages.find((p) => p.id === over.id)?.sectionId;
      if (!overSectionId || overSectionId === active.id) return;
      const index = targetIndexInSameList(sections, active.id, overSectionId);
      markJustMoved(active.id);
      updateSection.mutate({
        id: active.id,
        changes: { sortKey: sortKeyForMove(sections, active.id, index) },
      });
      return;
    }

    const page = tree.pages.find((p) => p.id === active.id);
    if (!page) return;
    if (over.kind === 'section') {
      // On a section's name or tab: to the end of that section.
      const target = pagesOf(tree, over.id);
      const sortKey = sortKeyForMove(target, page.id, target.length);
      updatePage.mutate({ id: page.id, changes: { sectionId: over.id, sortKey } });
      markJustMoved(page.id);
      return;
    }
    const overPage = tree.pages.find((p) => p.id === over.id);
    if (!overPage) return;
    const target = pagesOf(tree, overPage.sectionId);
    const index =
      overPage.sectionId === page.sectionId
        ? targetIndexInSameList(target, page.id, overPage.id)
        : target.findIndex((p) => p.id === overPage.id);
    const sortKey = sortKeyForMove(target, page.id, index);
    const changes =
      overPage.sectionId === page.sectionId
        ? { sortKey }
        : { sortKey, sectionId: overPage.sectionId };
    updatePage.mutate({ id: page.id, changes });
    markJustMoved(page.id);
  }

  /** The plain name, for the floating copy while dragging. */
  function labelOf(dragId: string): string {
    const item = parse(dragId);
    if (!tree || !item) return '';
    if (item.kind === 'section') return tree.sections.find((s) => s.id === item.id)?.name ?? '';
    const page = tree.pages.find((p) => p.id === item.id);
    return page ? pageTitle(page) : '';
  }

  /** Names for screen reader announcements. */
  function nameOf(dragId: string): string {
    const item = parse(dragId);
    if (!tree || !item) return 'item';
    if (item.kind === 'section')
      return `section ${tree.sections.find((s) => s.id === item.id)?.name ?? ''}`;
    const page = tree.pages.find((p) => p.id === item.id);
    return page ? `page ${pageTitle(page)}` : 'page';
  }

  return { onDragEnd, nameOf, labelOf };
}
