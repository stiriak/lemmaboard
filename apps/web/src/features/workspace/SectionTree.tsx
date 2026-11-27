/**
 * The sections of a notebook, each folding open to show its pages ("tree" layout).
 */
import { newId, sortKeyBetween, type Section } from '@lemmaboard/schema';
import { ChevronDown, ChevronRight, FilePlus, Palette, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../shared/Button.tsx';
import { ConfirmDialog } from '../../shared/ConfirmDialog.tsx';
import { ActionMenu, ContextActions, type MenuAction } from '../../shared/Menu.tsx';
import { NameColourDialog } from '../../shared/NameColourDialog.tsx';
import { paletteStyle } from '../../shared/palette.ts';
import { useCreatePage, useDeleteSection, useUpdateSection } from '../tree/actions.ts';
import { pagesOf, useTree } from '../tree/useTree.ts';
import { PageLink } from './PageLink.tsx';
import styles from './SectionTree.module.css';

export function SectionTree({
  sections,
  currentPageId,
}: {
  sections: Section[];
  currentPageId: string | null;
}) {
  if (sections.length === 0) return <p className={styles.empty}>No sections yet.</p>;
  return (
    <ul className={styles.sections}>
      {sections.map((section) => (
        <SectionItem key={section.id} section={section} currentPageId={currentPageId} />
      ))}
    </ul>
  );
}

function SectionItem({
  section,
  currentPageId,
}: {
  section: Section;
  currentPageId: string | null;
}) {
  const { data: tree } = useTree();
  const pages = tree ? pagesOf(tree, section.id) : [];
  const [open, setOpen] = useState(true);
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null);
  const update = useUpdateSection();
  const remove = useDeleteSection();
  const createPage = useCreatePage();
  const navigate = useNavigate();
  const close = (isOpen: boolean) => !isOpen && setDialog(null);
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

  const actions: MenuAction[] = [
    { label: 'New page', icon: FilePlus, onSelect: newPage },
    { label: 'Rename and colour…', icon: Palette, onSelect: () => setDialog('edit') },
    { label: 'Delete…', icon: Trash2, danger: true, onSelect: () => setDialog('delete') },
  ];

  const containsCurrent = pages.some((page) => page.id === currentPageId);

  return (
    <li className={styles.section} style={paletteStyle(section.colour)}>
      <ContextActions actions={actions}>
        <div className={styles.header}>
          <button
            className={styles.toggle}
            aria-expanded={open}
            aria-controls={listId}
            onClick={() => setOpen(!open)}
          >
            {open ? <ChevronDown size={16} aria-hidden /> : <ChevronRight size={16} aria-hidden />}
            <span className={styles.marker} aria-hidden />
            <span className={styles.name}>{section.name}</span>
          </button>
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

      <NameColourDialog
        open={dialog === 'edit'}
        onOpenChange={close}
        title="Rename section"
        nameLabel="Name"
        submitLabel="Save"
        initialName={section.name}
        initialColour={section.colour}
        onSubmit={(name, colour) => update.mutate({ id: section.id, changes: { name, colour } })}
      />
      <ConfirmDialog
        open={dialog === 'delete'}
        onOpenChange={close}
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
