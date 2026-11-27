/**
 * The "tabs" layout, side part: the pages of the selected section, with "New page".
 */
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import type { Section } from '@lemmaboard/schema';
import { FilePlus } from 'lucide-react';
import { Button } from '../../shared/Button.tsx';
import { PageLink } from './PageLink.tsx';
import styles from './PageListPanel.module.css';
import treeStyles from './SectionTree.module.css';
import { useSectionMenu } from './useSectionMenu.tsx';
import { pageDragId } from './useTreeDrag.ts';

interface Props {
  section: Section | undefined;
  currentPageId: string | null;
  className?: string;
}

export function PageListPanel({ section, currentPageId, className }: Props) {
  return (
    <nav className={`${styles.panel} ${className ?? ''}`} aria-label="Pages">
      {section ? (
        <Pages section={section} currentPageId={currentPageId} />
      ) : (
        <p className={styles.empty}>No sections yet. Add one with “+” above.</p>
      )}
    </nav>
  );
}

function Pages({ section, currentPageId }: { section: Section; currentPageId: string | null }) {
  const menu = useSectionMenu(section, { currentPageId });
  return (
    <>
      <h2 className={styles.heading}>{section.name}</h2>
      <SortableContext
        items={menu.pages.map((p) => pageDragId(p.id))}
        strategy={verticalListSortingStrategy}
      >
        <ul className={styles.list}>
          {menu.pages.map((page) => (
            <PageLink
              key={page.id}
              page={page}
              current={page.id === currentPageId}
              siblings={menu.pages}
            />
          ))}
        </ul>
      </SortableContext>
      <Button variant="plain" className={treeStyles.newPage} onClick={menu.newPage}>
        <FilePlus size={16} aria-hidden />
        New page
      </Button>
      {menu.dialogs}
    </>
  );
}
