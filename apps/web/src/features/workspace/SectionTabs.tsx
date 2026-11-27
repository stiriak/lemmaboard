/**
 * The "tabs" layout, top part: the notebook (name or dropdown), then its sections as coloured
 * tabs that scroll sideways when there are many, then "New section".
 */
import highlight from '../../shared/Highlight.module.css';
import { useIsDropTarget, useJustMoved } from '../../shared/justMoved.ts';
import { horizontalListSortingStrategy, SortableContext } from '@dnd-kit/sortable';
import type { Notebook, Section } from '@lemmaboard/schema';
import { Plus } from 'lucide-react';
import { useSortableItem } from '../../shared/dnd.ts';
import { InlineEdit } from '../../shared/InlineEdit.tsx';
import { ActionMenu, ContextActions } from '../../shared/Menu.tsx';
import { paletteStyle } from '../../shared/palette.ts';
import { NotebookHeading } from '../navigation/NotebookHeading.tsx';
import styles from './SectionTabs.module.css';
import { useSectionMenu } from './useSectionMenu.tsx';
import { sectionDragId } from './useTreeDrag.ts';

interface SectionTabsProps {
  notebook: Notebook;
  sections: Section[];
  selectedId: string | null;
  currentPageId: string | null;
  newSectionId: string | null;
  onSelect(section: Section): void;
  onNewSection(): void;
}

export function SectionTabs(props: SectionTabsProps) {
  const { notebook, sections, selectedId, currentPageId, newSectionId, onSelect, onNewSection } =
    props;
  return (
    <div className={styles.bar}>
      <div className={styles.notebook}>
        <NotebookHeading notebook={notebook} />
      </div>
      <SortableContext
        items={sections.map((s) => sectionDragId(s.id))}
        strategy={horizontalListSortingStrategy}
      >
        <ul className={styles.tabs} aria-label={`Sections of ${notebook.name}`}>
          {sections.map((section) => (
            <Tab
              key={section.id}
              section={section}
              selected={section.id === selectedId}
              currentPageId={currentPageId}
              isNew={section.id === newSectionId}
              onSelect={() => onSelect(section)}
            />
          ))}
        </ul>
      </SortableContext>
      <button
        className={styles.add}
        onClick={onNewSection}
        aria-label="New section"
        title="New section"
      >
        <Plus size={18} aria-hidden />
      </button>
    </div>
  );
}

interface TabProps {
  section: Section;
  selected: boolean;
  currentPageId: string | null;
  isNew: boolean;
  onSelect(): void;
}

function Tab({ section, selected, currentPageId, isNew, onSelect }: TabProps) {
  const menu = useSectionMenu(section, { currentPageId, isNew });
  // Drag a tab to reorder sections; drop a page on a tab to move it into that section.
  const drag = useSortableItem(sectionDragId(section.id), `section ${section.name}`);
  const moved = useJustMoved(section.id);
  // Highlighted while a page from another section is dragged onto this tab.
  const dropTarget = useIsDropTarget(
    section.id,
    menu.pages.map((p) => p.id),
  );
  return (
    <li
      className={`${styles.item} ${dropTarget ? highlight.dropTarget : ''} ${moved.justMoved ? highlight.justMoved : ''}`}
      data-just-moved={moved.justMoved || undefined}
      data-drop-target={dropTarget || undefined}
      ref={(node) => {
        drag.nodeRef(node);
        moved.setElement(node);
      }}
      style={{ ...paletteStyle(section.colour), ...drag.style }}
    >
      {menu.renaming ? (
        <InlineEdit
          value={section.name}
          label="Section name"
          onDone={menu.finishRename}
          className={styles.edit}
        />
      ) : (
        <ContextActions actions={menu.actions}>
          <button
            {...drag.handleProps}
            className={styles.tab}
            aria-pressed={selected}
            onClick={onSelect}
          >
            {section.name}
          </button>
        </ContextActions>
      )}
      {selected && !menu.renaming && (
        <ActionMenu label={`Actions for section ${section.name}`} actions={menu.actions} />
      )}
      {menu.dialogs}
    </li>
  );
}
