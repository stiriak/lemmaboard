/**
 * The tags of a page: chips, and a "Tags" button that opens a list to tick tags on or off
 * and to create a new one. They sit in the top bar, so only a few chips are shown; the button
 * counts the rest ("+2"). On narrow screens the button alone shows how many there are.
 */
import { newId, PALETTE_COLOURS, type PageSummary } from '@lemmaboard/schema';
import * as Popover from '@radix-ui/react-popover';
import { Tags } from 'lucide-react';
import { useState } from 'react';
import { paletteStyle } from '../../shared/palette.ts';
import { useCreateTag, useSetPageTags } from '../tree/tag-actions.ts';
import { useTree } from '../tree/useTree.ts';
import { TagChip } from './TagChip.tsx';
import styles from './Tags.module.css';

/** Chips shown before the rest is only counted. */
const MAX_CHIPS = 2;

export function PageTags({ page }: { page: PageSummary }) {
  const { data: tree } = useTree();
  const setTags = useSetPageTags();
  const createTag = useCreateTag();
  const [newName, setNewName] = useState('');
  const tags = tree?.tags ?? [];
  const onPage = tags.filter((tag) => page.tagIds.includes(tag.id));
  const hidden = Math.max(0, onPage.length - MAX_CHIPS);

  function toggle(tagId: string, on: boolean) {
    const tagIds = on ? [...page.tagIds, tagId] : page.tagIds.filter((id) => id !== tagId);
    setTags.mutate({ pageId: page.id, tagIds });
  }

  async function create() {
    const name = newName.trim();
    if (!name) return;
    const existing = tags.find((tag) => tag.name.toLocaleLowerCase() === name.toLocaleLowerCase());
    setNewName('');
    if (existing) return toggle(existing.id, true);
    const id = newId();
    const colour = PALETTE_COLOURS[tags.length % PALETTE_COLOURS.length]!;
    // The tag must exist on the server before it can be put on the page.
    await createTag.mutateAsync({ id, name, colour });
    setTags.mutate({ pageId: page.id, tagIds: [...page.tagIds, id] });
  }

  return (
    <div className={styles.pageTags}>
      {onPage.slice(0, MAX_CHIPS).map((tag) => (
        <span key={tag.id} className={styles.topChip}>
          <TagChip tag={tag} />
        </span>
      ))}
      <Popover.Root>
        <Popover.Trigger
          className={styles.tagsButton}
          title={onPage.length > 0 ? onPage.map((tag) => tag.name).join(', ') : undefined}
        >
          <Tags size={16} aria-hidden />
          Tags
          {hidden > 0 && <span className={styles.countMore}>+{hidden}</span>}
          {onPage.length > 0 && <span className={styles.countAll}>{onPage.length}</span>}
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            className={styles.popover}
            align="start"
            sideOffset={4}
            aria-label="Tags of this page"
          >
            {tags.length === 0 && <p className={styles.muted}>No tags yet. Type a name below.</p>}
            <ul className={styles.checklist}>
              {tags.map((tag) => (
                <li key={tag.id}>
                  <label className={styles.check}>
                    <input
                      type="checkbox"
                      checked={page.tagIds.includes(tag.id)}
                      onChange={(event) => toggle(tag.id, event.target.checked)}
                    />
                    <span className={styles.dot} style={paletteStyle(tag.colour)} aria-hidden />
                    {tag.name}
                  </label>
                </li>
              ))}
            </ul>
            <form
              className={styles.newTag}
              onSubmit={(event) => {
                event.preventDefault();
                void create();
              }}
            >
              <input
                className={styles.newTagInput}
                value={newName}
                maxLength={60}
                onChange={(event) => setNewName(event.target.value)}
                placeholder="New tag"
                aria-label="New tag name"
              />
              <button type="submit" className={styles.addButton} disabled={!newName.trim()}>
                Add
              </button>
            </form>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
