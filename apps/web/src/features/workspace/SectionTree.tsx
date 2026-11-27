/**
 * The sections of a notebook, each folding open to show its pages ("tree" layout).
 */
import type { Section } from '@lemmaboard/schema';
import { ChevronDown, ChevronRight, FilePlus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../shared/Button.tsx';
import { InlineEdit } from '../../shared/InlineEdit.tsx';
import { ActionMenu, ContextActions } from '../../shared/Menu.tsx';
import { paletteStyle } from '../../shared/palette.ts';
import { PageLink } from './PageLink.tsx';
import styles from './SectionTree.module.css';
import { useSectionMenu } from './useSectionMenu.tsx';

interface SectionTreeProps {
  sections: Section[];
  currentPageId: string | null;
  /** A section just created: it starts with its name being edited. */
  newSectionId: string | null;
}

export function SectionTree({ sections, currentPageId, newSectionId }: SectionTreeProps) {
  if (sections.length === 0) return <p className={styles.empty}>No sections yet.</p>;
  return (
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
  const listId = `section-${section.id}`;

  return (
    <li className={styles.section} style={paletteStyle(section.colour)}>
      <ContextActions actions={menu.actions}>
        <div className={styles.header}>
          {menu.renaming ? (
            <div className={styles.renaming}>
              <span className={styles.marker} aria-hidden />
              <InlineEdit value={section.name} label="Section name" onDone={menu.finishRename} />
            </div>
          ) : (
            <button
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
      )}
      {menu.dialogs}
    </li>
  );
}
