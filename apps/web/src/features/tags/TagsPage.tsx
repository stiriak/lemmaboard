/**
 * /tags and /tags/<id>: every tag (rename, colour, delete), and the pages with the chosen tag.
 */
import type { Tag } from '@lemmaboard/schema';
import { Pencil, Tag as TagIcon, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ConfirmDialog } from '../../shared/ConfirmDialog.tsx';
import { InlineEdit } from '../../shared/InlineEdit.tsx';
import { ActionMenu, type MenuEntry } from '../../shared/Menu.tsx';
import { paletteStyle } from '../../shared/palette.ts';
import screen from '../../shared/Screen.module.css';
import { pageLocation } from '../bookshelf/PageShortcuts.tsx';
import { useDeleteTag, useUpdateTag } from '../tree/tag-actions.ts';
import { bySortKey, pageTitle, useTree } from '../tree/useTree.ts';
import styles from './Tags.module.css';

export function TagsPage() {
  const { tagId } = useParams();
  const { data: tree } = useTree();
  if (!tree) return <p className={screen.screen}>Loading…</p>;
  const selected = tree.tags.find((tag) => tag.id === tagId);
  const pages = selected
    ? bySortKey(tree.pages.filter((page) => page.tagIds.includes(selected.id)))
    : [];

  return (
    <div className={screen.screen}>
      <h1>Tags</h1>
      {tree.tags.length === 0 ? (
        <p className={styles.muted}>
          No tags yet. Add tags to a page with the “Tags” button above it.
        </p>
      ) : (
        <div className={styles.layout}>
          <ul className={styles.tagList} aria-label="All tags">
            {tree.tags.map((tag) => (
              <TagRow
                key={tag.id}
                tag={tag}
                count={tree.pages.filter((page) => page.tagIds.includes(tag.id)).length}
                selected={tag.id === tagId}
              />
            ))}
          </ul>
          <section
            className={styles.pagesBox}
            aria-label={selected ? `Pages tagged ${selected.name}` : 'Pages'}
          >
            {!selected && <p className={styles.muted}>Choose a tag to see its pages.</p>}
            {selected && (
              <>
                <h2 className={styles.pagesTitle}>Pages tagged “{selected.name}”</h2>
                {pages.length === 0 && <p className={styles.muted}>No pages have this tag.</p>}
                <ul className={styles.pageList}>
                  {pages.map((page) => (
                    <li key={page.id}>
                      <Link to={`/page/${page.id}`} className={styles.pageLink}>
                        <span>{pageTitle(page)}</span>
                        <span className={styles.muted}>{pageLocation(tree, page)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function TagRow({ tag, count, selected }: { tag: Tag; count: number; selected: boolean }) {
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const update = useUpdateTag();
  const remove = useDeleteTag();
  const actions: MenuEntry[] = [
    { label: 'Rename', icon: Pencil, onSelect: () => setRenaming(true) },
    {
      colour: tag.colour,
      onColour: (colour) => update.mutate({ id: tag.id, changes: { colour } }),
    },
    { label: 'Delete…', icon: Trash2, danger: true, onSelect: () => setDeleting(true) },
  ];
  return (
    <li className={styles.tagRow}>
      {renaming ? (
        <InlineEdit
          value={tag.name}
          label="Tag name"
          maxLength={60}
          onDone={(name) => {
            setRenaming(false);
            if (name) update.mutate({ id: tag.id, changes: { name } });
          }}
        />
      ) : (
        <Link
          to={`/tags/${tag.id}`}
          className={styles.tagLink}
          aria-current={selected ? 'page' : undefined}
        >
          <span className={styles.dot} style={paletteStyle(tag.colour)} aria-hidden />
          <TagIcon size={14} aria-hidden />
          <span className={styles.tagName}>{tag.name}</span>
          <span className={styles.muted}>{count}</span>
        </Link>
      )}
      <ActionMenu label={`Actions for tag ${tag.name}`} actions={actions} />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete tag “${tag.name}”?`}
        description={`It is removed from ${count === 1 ? '1 page' : `${count} pages`}; the pages stay. This cannot be undone.`}
        confirmLabel="Delete tag"
        onConfirm={() => remove.mutate(tag.id)}
      />
    </li>
  );
}
