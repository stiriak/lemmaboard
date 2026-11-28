/**
 * Arranges a notebook's panels by the layout settings (feature 16):
 *
 *   [rail] [tree panel  ] [page          ]     sectionStyle "tree"
 *   [rail] [page list   ] [tabs / page   ]     sectionStyle "tabs"
 *
 * The rail is left out with the dropdown layout (or on narrow screens). With the panels on the
 * right, the same row is mirrored. Ctrl+\ (or the button above the page) hides all panels.
 */
import { DndContext } from '@dnd-kit/core';
import type { Notebook, PageSummary, Section } from '@lemmaboard/schema';
import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { announcements, useDragSensors } from '../../shared/dnd.ts';
import { DragPreview, useDragPreview } from '../../shared/DragPreview.tsx';
import { SHORTCUTS, useShortcut } from '../../shared/shortcuts.ts';
import { useLayoutStore } from '../layout/layoutStore.ts';
import { useLayout } from '../layout/useLayout.ts';
import { NotebookRail } from '../navigation/NotebookRail.tsx';
import { useNewSection } from '../navigation/useNewSection.ts';
import { sectionsOf, startPageOfSection, useTree } from '../tree/useTree.ts';
import { PageListPanel } from './PageListPanel.tsx';
import { PanelResizer } from './PanelResizer.tsx';
import { usePanelWidths } from './panelWidths.ts';
import { SectionTabs } from './SectionTabs.tsx';
import { Sidebar } from './Sidebar.tsx';
import { treeCollisions, useTreeDrag } from './useTreeDrag.ts';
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
  const sensors = useDragSensors();
  const drag = useTreeDrag(tree, notebook.id);
  const preview = useDragPreview();

  const sections = tree ? sectionsOf(tree, notebook.id) : [];
  const currentPageId = currentPage?.id ?? null;

  // The tabs layout shows one section's pages: the one of the open page, or the tab chosen.
  const [selectedId, setSelectedId] = useState(currentPage?.sectionId ?? null);
  // Follow the open page: when another page is opened, or the page moves to another section.
  // (Not on every reload of the same data, which would undo choosing a tab.)
  const currentSectionId = currentPage?.sectionId ?? null;
  useEffect(() => {
    if (currentSectionId) setSelectedId(currentSectionId);
  }, [currentPageId, currentSectionId]);
  const selected = sections.find((s) => s.id === selectedId) ?? sections[0];

  const selectSection = useCallback(
    (section: Section) => {
      setSelectedId(section.id);
      if (!tree) return;
      // Open the page of that section used last, else its first page.
      const target = startPageOfSection(tree, section.id);
      if (target) void navigate(`/page/${target.id}`);
    },
    [tree, navigate],
  );

  const showPanels = !layout.panelsHidden;
  const tabs = layout.sectionStyle === 'tabs';
  // Panel widths chosen with the PanelResizer, as CSS variables for the panels' styles.
  const widths = usePanelWidths((state) => state.widths);
  const widthStyle = {
    ...(widths.tree ? { '--panel-width-tree': `${widths.tree}px` } : {}),
    ...(widths.tabs ? { '--panel-width-tabs': `${widths.tabs}px` } : {}),
  } as CSSProperties;

  return (
    <div className={styles.workspace} data-side={layout.side} style={widthStyle}>
      {showPanels && layout.notebookSwitcher === 'rail' && (
        <NotebookRail currentNotebookId={notebook.id} className={styles.panel} />
      )}
      {/* Drag and drop of sections and pages (the rail has its own, for notebooks). */}
      <DndContext
        sensors={sensors}
        collisionDetection={treeCollisions}
        onDragStart={preview.onDragStart}
        onDragEnd={(event) => {
          preview.clear();
          drag.onDragEnd(event);
        }}
        onDragCancel={preview.clear}
        accessibility={{ announcements: announcements(drag.nameOf) }}
      >
        {showPanels && !tabs && (
          <Sidebar notebook={notebook} currentPageId={currentPageId} className={styles.panel} />
        )}
        {showPanels && !tabs && <PanelResizer kind="tree" side={layout.side} />}
        {showPanels && tabs && (
          <PageListPanel
            section={selected}
            currentPageId={currentPageId}
            className={styles.panel}
          />
        )}
        {showPanels && tabs && <PanelResizer kind="tabs" side={layout.side} />}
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
        <DragPreview label={preview.active ? drag.labelOf(preview.active) : null} />
      </DndContext>
    </div>
  );
}
