/**
 * The notebook dropdown: a button with the current notebook's name and colour. It opens a list
 * of pinned notebooks first, then recently opened ones, then all, with a search box. Notebooks
 * hidden from the rail are listed too.
 */
import type { Notebook } from '@lemmaboard/schema';
import * as Popover from '@radix-ui/react-popover';
import { ChevronDown, Pin } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { paletteStyle } from '../../shared/palette.ts';
import { activeNotebooks, useTree } from '../tree/useTree.ts';
import styles from './NotebookDropdown.module.css';

const RECENT_COUNT = 5;

export function NotebookDropdown({ current }: { current: Notebook }) {
  const { data: tree } = useTree();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const notebooks = tree ? activeNotebooks(tree) : [];

  function choose(notebook: Notebook) {
    setOpen(false);
    setQuery('');
    void navigate(`/notebook/${notebook.id}`);
  }

  const search = query.trim().toLocaleLowerCase();
  const groups: [string, Notebook[]][] = search
    ? [['Found', notebooks.filter((n) => n.name.toLocaleLowerCase().includes(search))]]
    : groupsOf(notebooks);

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        className={styles.trigger}
        aria-label={`Switch notebook (now: ${current.name})`}
      >
        <span className={styles.swatch} style={paletteStyle(current.colour)} aria-hidden />
        <span className={styles.current}>{current.name}</span>
        <ChevronDown size={16} aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className={styles.content} align="start" sideOffset={4}>
          <input
            className={styles.search}
            type="search"
            placeholder="Find a notebook"
            aria-label="Find a notebook"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              // Enter opens the first notebook found.
              const first = groups.flatMap(([, list]) => list)[0];
              if (event.key === 'Enter' && first) choose(first);
            }}
            autoFocus
          />
          {groups.map(([title, list]) =>
            list.length === 0 ? null : (
              <section key={title} aria-label={title}>
                <h3 className={styles.group}>{title}</h3>
                <ul className={styles.list}>
                  {list.map((notebook) => (
                    <li key={notebook.id}>
                      <button
                        className={styles.item}
                        onClick={() => choose(notebook)}
                        aria-current={notebook.id === current.id ? 'true' : undefined}
                      >
                        <span
                          className={styles.swatch}
                          style={paletteStyle(notebook.colour)}
                          aria-hidden
                        />
                        <span className={styles.name}>{notebook.name}</span>
                        {notebook.pinned && <Pin size={14} aria-label="Pinned" />}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ),
          )}
          {search && groups[0]?.[1].length === 0 && (
            <p className={styles.none}>No notebook called that.</p>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Pinned, then the most recently opened (not pinned), then all (in shelf order). */
function groupsOf(notebooks: Notebook[]): [string, Notebook[]][] {
  const pinned = notebooks.filter((n) => n.pinned);
  const recent = notebooks
    .filter((n) => !n.pinned && n.lastOpenedAt)
    .sort((a, b) => (b.lastOpenedAt ?? '').localeCompare(a.lastOpenedAt ?? ''))
    .slice(0, RECENT_COUNT);
  return [
    ['Pinned', pinned],
    ['Recent', recent],
    ['All notebooks', notebooks],
  ];
}
