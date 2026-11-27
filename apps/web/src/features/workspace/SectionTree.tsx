/**
 * The sections of a notebook, each folding open to show its pages ("tree" layout).
 */
import { newId, sortKeyBetween, type Section } from '@lemmaboard/schema';
import { ChevronDown, ChevronRight, FilePlus, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../shared/Button.tsx';
import { ConfirmDialog } from '../../shared/ConfirmDialog.tsx';
import { InlineEdit } from '../../shared/InlineEdit.tsx';
import { ActionMenu, ContextActions, type MenuEntry } from '../../shared/Menu.tsx';
import { paletteStyle } from '../../shared/palette.ts';
import { useCreatePage, useDeleteSection, useUpdateSection } from '../tree/actions.ts';
import { pagesOf, useTree } from '../tree/useTree.ts';
import { PageLink } from './PageLink.tsx';
import styles from './SectionTree.module.css';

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
  const { data: tree } = useTree();
  const pages = tree ? pagesOf(tree, section.id) : [];
  const [open, setOpen] = useState(true);
  const [deleting, setDeleting] = useState(false);
  // useState only uses this the first time: a new section starts with its name being edited.
  const [renaming, setRenaming] = useState(isNew);
  const update = useUpdateSection();
  const remove = useDeleteSection();
  const createPage = useCreatePage();
  const navigate = useNavigate();
  const listId = `section-${section.id}`;

  function newPage() {
    const id = newId();
    createPage.mutate({
      id,
      sectionId: section.id,
      title: '',
      sortKey: sortKeyBetween(pages.at(-1)?.sortKey ?? null, null),
    });
    setOpen(true);
    // The page view puts the cursor in the title, so you can name the page right away.
    void navigate(`/page/${id}`, { state: { focusTitle: true } });
  }

  const actions: MenuEntry[] = [
    { label: 'New page', icon: FilePlus, onSelect: newPage },
    { label: 'Rename', icon: Pencil, onSelect: () => setRenaming(true) },
    {
      colour: section.colour,
      onColour: (colour) => update.mutate({ id: section.id, changes: { colour } }),
    },
    { label: 'Delete…', icon: Trash2, danger: true, onSelect: () => setDeleting(true) },
  ];

  const containsCurrent = pages.some((page) => page.id === currentPageId);

  return (
    <li className={styles.section} style={paletteStyle(section.colour)}>
      <ContextActions actions={actions}>
        <div className={styles.header}>
          {renaming ? (
            <div className={styles.renaming}>
              <span className={styles.marker} aria-hidden />
              <InlineEdit
                value={section.name}
                label="Section name"
                onDone={(name) => {
                  setRenaming(false);
                  if (name) update.mutate({ id: section.id, changes: { name } });
                }}
              />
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
          <ActionMenu label={`Actions for section ${section.name}`} actions={actions} />
        </div>
      </ContextActions>

      {open && (
        <ul id={listId} className={styles.pages}>
          {pages.map((page) => (
            <PageLink
              key={page.id}
              page={page}
              current={page.id === currentPageId}
              siblings={pages}
            />
          ))}
          <li>
            <Button variant="plain" className={styles.newPage} onClick={newPage}>
              <FilePlus size={16} aria-hidden />
              New page
            </Button>
          </li>
        </ul>
      )}

      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete section “${section.name}”?`}
        description={`The section and its ${pages.length === 1 ? 'page go' : `${pages.length} pages go`} to Recently deleted (in the menu), where you can bring them back.`}
        confirmLabel="Delete section"
        onConfirm={() => {
          remove.mutate(section.id);
          if (containsCurrent) void navigate(`/notebook/${section.notebookId}`, { replace: true });
        }}
      />
    </li>
  );
}
