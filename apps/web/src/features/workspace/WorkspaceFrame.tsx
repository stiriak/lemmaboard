/**
 * Arranges a notebook's panels by the layout settings (feature 16):
 *
 *   [rail] [tree panel  ] [page          ]     sectionStyle "tree"
 *   [rail] [page list   ] [tabs / page   ]     sectionStyle "tabs"
 *
 * The rail is left out with the dropdown layout (or on narrow screens). With the panels on the
 * right, the same row is mirrored. Ctrl+\ (or the button above the page) hides all panels.
 */
import type { Notebook, PageSummary, Section } from '@lemmaboard/schema';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { SHORTCUTS, useShortcut } from '../../shared/shortcuts.ts';
import { useLayoutStore } from '../layout/layoutStore.ts';
import { useLayout } from '../layout/useLayout.ts';
import { NotebookRail } from '../navigation/NotebookRail.tsx';
import { useNewSection } from '../navigation/useNewSection.ts';
import { pagesOf, sectionsOf, useTree } from '../tree/useTree.ts';
import { PageListPanel } from './PageListPanel.tsx';
import { SectionTabs } from './SectionTabs.tsx';
import { Sidebar } from './Sidebar.tsx';
import styles from './Workspace.module.css';

interface Props {
  notebook: Notebook;
  currentPage: PageSummary | null;
  children: ReactNode;
}

export function WorkspaceFrame({ notebook, currentPage, children }: Props) {
  const { data: tree } = useTree();
  const layout = useLayout();
  const togglePanels = useLayoutStore((state) => state.togglePanels);
  useShortcut(SHORTCUTS.togglePanels, togglePanels);
  const navigate = useNavigate();
  const newSection = useNewSection(notebook);
  const [newSectionId, setNewSectionId] = useState<string | null>(null);

  const sections = tree ? sectionsOf(tree, notebook.id) : [];
  const currentPageId = currentPage?.id ?? null;

  // The tabs layout shows one section's pages: the one of the open page, or the tab chosen.
  const [selectedId, setSelectedId] = useState(currentPage?.sectionId ?? null);
  useEffect(() => {
    if (currentPage) setSelectedId(currentPage.sectionId);
  }, [currentPage]);
  const selected = sections.find((s) => s.id === selectedId) ?? sections[0];

  const selectSection = useCallback(
    (section: Section) => {
      setSelectedId(section.id);
      if (!tree) return;
      // Open the page of that section used last, else its first page.
      const pages = pagesOf(tree, section.id);
      const recent = [...pages].sort((a, b) =>
        (b.lastOpenedAt ?? '').localeCompare(a.lastOpenedAt ?? ''),
      )[0];
      const target = recent?.lastOpenedAt ? recent : pages[0];
      if (target) void navigate(`/page/${target.id}`);
    },
    [tree, navigate],
  );

  const showPanels = !layout.panelsHidden;
  const tabs = layout.sectionStyle === 'tabs';

  return (
    <div className={styles.workspace} data-side={layout.side}>
      {showPanels && layout.notebookSwitcher === 'rail' && (
        <NotebookRail currentNotebookId={notebook.id} className={styles.panel} />
      )}
      {showPanels && !tabs && (
        <Sidebar notebook={notebook} currentPageId={currentPageId} className={styles.panel} />
      )}
      {showPanels && tabs && (
        <PageListPanel section={selected} currentPageId={currentPageId} className={styles.panel} />
      )}
      <div className={styles.main}>
        {showPanels && tabs && (
          <SectionTabs
            notebook={notebook}
            sections={sections}
            selectedId={selected?.id ?? null}
            currentPageId={currentPageId}
            newSectionId={newSectionId}
            onSelect={selectSection}
            onNewSection={() => {
              const id = newSection();
              setNewSectionId(id);
              setSelectedId(id);
            }}
          />
        )}
        {children}
      </div>
    </div>
  );
}
