/**
 * The page title, edited in place: type, then Enter or click elsewhere to save; Escape undoes.
 */
import type { PageSummary } from '@lemmaboard/schema';
import { useEffect, useRef, useState } from 'react';
import { useUpdatePage } from '../tree/actions.ts';
import { UNTITLED_PAGE } from '../tree/useTree.ts';
import styles from './PageView.module.css';

export function PageTitle({ page, autoFocus }: { page: PageSummary; autoFocus: boolean }) {
  const update = useUpdatePage();
  const [title, setTitle] = useState(page.title);
  const input = useRef<HTMLInputElement>(null);

  // Show changes made elsewhere (e.g. renamed in the sidebar), unless the user is typing here.
  useEffect(() => {
    if (document.activeElement !== input.current) setTitle(page.title);
  }, [page.title]);

  useEffect(() => {
    if (autoFocus) input.current?.focus();
  }, [autoFocus]);

  function save() {
    const trimmed = title.trim();
    if (trimmed !== page.title) update.mutate({ id: page.id, changes: { title: trimmed } });
  }

  return (
    <input
      ref={input}
      className={styles.title}
      value={title}
      placeholder={UNTITLED_PAGE}
      aria-label="Page title"
      maxLength={300}
      onChange={(event) => setTitle(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') {
          setTitle(page.title);
          // Wait for React to show the old title before leaving the field (blur saves).
          requestAnimationFrame(() => input.current?.blur());
        }
      }}
    />
  );
}
