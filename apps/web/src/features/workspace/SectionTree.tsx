/**
 * The sections of a notebook, each folding open to show its pages ("tree" layout).
 * Sections and pages can be dragged (see useTreeDrag.ts; the DndContext is in WorkspaceFrame).
 */
import highlight from '../../shared/Highlight.module.css';
import { useIsDropTarget, useJustMoved, useJustMovedStore } from '../../shared/justMoved.ts';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import type { Section } from '@lemmaboard/schema';
import { ChevronDown, ChevronRight, FilePlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../shared/Button.tsx';
import { useSortableItem } from '../../shared/dnd.ts';
import { InlineEdit } from '../../shared/InlineEdit.tsx';
import { ActionMenu, ContextActions } from '../../shared/Menu.tsx';
import { paletteStyle } from '../../shared/palette.ts';
import { PageLink } from './PageLink.tsx';
import styles from './SectionTree.module.css';
import { useSectionMenu } from './useSectionMenu.tsx';
import { pageDragId, sectionDragId } from './useTreeDrag.ts';

interface SectionTreeProps {
  sections: Section[];
  currentPageId: string | null;
  /** A section just created: it starts with its name being edited. */
  newSectionId: string | null;
}

export function SectionTree({ sections, currentPageId, newSectionId }: SectionTreeProps) {
  if (sections.length === 0) return <p className={styles.empty}>No sections yet.</p>;
  return (
    <SortableContext
      items={sections.map((s) => sectionDragId(s.id))}
      strategy={verticalListSortingStrategy}
    >
      <ul className={styles.sections}>
        {sections.map((section) => (
          <SectionItem
            key={section.id}
            section={section}
            currentPageId={currentPageId}
            isNew={section.id === newSectionId}
          />
        ))}
      </ul>
    </SortableContext>
  );
}

interface SectionItemProps {
  section: Section;
  currentPageId: string | null;
  isNew: boolean;
}

function SectionItem({ section, currentPageId, isNew }: SectionItemProps) {
  const [open, setOpen] = useState(true);
  const menu = useSectionMenu(section, { currentPageId, isNew, onNewPage: () => setOpen(true) });
  const drag = useSortableItem(sectionDragId(section.id), `section ${section.name}`);
  const listId = `section-${section.id}`;
  const moved = useJustMoved(section.id);
  const pageIds = menu.pages.map((p) => p.id);
  // Highlighted while a page from another section is dragged over it.
  const dropTarget = useIsDropTarget(section.id, pageIds);
  // A page just dropped here: open the section, so it can be seen.
  const pageJustMoved = useJustMovedStore(
    (state) => state.id !== null && pageIds.includes(state.id),
  );
  useEffect(() => {
    if (pageJustMoved) setOpen(true);
  }, [pageJustMoved]);

  return (
    <li
      className={`${styles.section} ${moved.justMoved ? highlight.justMoved : ''}`}
      data-just-moved={moved.justMoved || undefined}
      ref={(node) => {
        drag.nodeRef(node);
        moved.setElement(node);
      }}
      style={{ ...paletteStyle(section.colour), ...drag.style }}
    >
      <ContextActions actions={menu.actions}>
        <div
          className={`${styles.header} ${dropTarget ? highlight.dropTarget : ''}`}
          data-drop-target={dropTarget || undefined}
        >
          {menu.renaming ? (
            <div className={styles.renaming}>
              <span className={styles.marker} aria-hidden />
              <InlineEdit value={section.name} label="Section name" onDone={menu.finishRename} />
            </div>
          ) : (
            <button
              {...drag.handleProps}
              className={styles.toggle}
              aria-expanded={open}
              aria-controls={listId}
              onClick={() => setOpen(!open)}
            >
              {open ? (
                <ChevronDown size={16} aria-hidden />
              ) : (
                <ChevronRight size={16} aria-hidden />
              )}
              <span className={styles.marker} aria-hidden />
              <span className={styles.name}>{section.name}</span>
            </button>
          )}
          <ActionMenu label={`Actions for section ${section.name}`} actions={menu.actions} />
        </div>
      </ContextActions>

      {open && (
        <SortableContext
          items={menu.pages.map((p) => pageDragId(p.id))}
          strategy={verticalListSortingStrategy}
        >
          <ul id={listId} className={styles.pages}>
            {menu.pages.map((page) => (
              <PageLink
                key={page.id}
                page={page}
                current={page.id === currentPageId}
                siblings={menu.pages}
              />
            ))}
            <li>
              <Button variant="plain" className={styles.newPage} onClick={menu.newPage}>
                <FilePlus size={16} aria-hidden />
                New page
              </Button>
            </li>
          </ul>
        </SortableContext>
      )}
      {menu.dialogs}
    </li>
  );
}
