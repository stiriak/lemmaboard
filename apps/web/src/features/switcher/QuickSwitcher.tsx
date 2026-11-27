/**
 * Ctrl+K: find any notebook, section or page by its title and open it.
 * Empty: favourites, recently opened pages and the notebooks. "#tag" lists pages with that tag.
 * cmdk provides the keyboard handling (arrow keys, Enter); the search is ours (search.ts).
 */
import type { Tree } from '@lemmaboard/schema';
import { Command } from 'cmdk';
import { BookOpen, Clock, FileText, FolderOpen, Star } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Dialog } from '../../shared/Dialog.tsx';
import { favouritePages, pageLocation, recentPages } from '../bookshelf/PageShortcuts.tsx';
import { activeNotebooks, pageTitle, startPageOfSection, useTree } from '../tree/useTree.ts';
import styles from './QuickSwitcher.module.css';
import { searchTree } from './search.ts';

export function QuickSwitcher({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
}) {
  const { data: tree } = useTree();
  const [query, setQuery] = useState('');
  // The highlighted item (Enter opens it). After each change of the text, the first result.
  const [highlighted, setHighlighted] = useState('');
  const navigate = useNavigate();
  useEffect(() => {
    if (tree) setHighlighted(firstValue(tree, query));
  }, [tree, query]);

  function go(path: string) {
    onOpenChange(false);
    setQuery('');
    void navigate(path);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Go to a notebook, section or page">
      <Command
        shouldFilter={false}
        label="Go to"
        className={styles.command}
        value={highlighted}
        onValueChange={setHighlighted}
      >
        <Command.Input
          className={styles.input}
          value={query}
          onValueChange={setQuery}
          placeholder="Type a title, or # and a tag"
          aria-label="Search titles"
          autoFocus
        />
        <Command.List className={styles.list}>
          {tree &&
            (query.trim() ? (
              <Results tree={tree} query={query} go={go} />
            ) : (
              <Suggestions tree={tree} go={go} />
            ))}
        </Command.List>
      </Command>
    </Dialog>
  );
}

type Go = (path: string) => void;

// Item values, the same in the lists below and in firstValue().
const notebookValue = (id: string) => `notebook-${id}`;
const sectionValue = (id: string) => `section-${id}`;
// cmdk compares values in lower case, so they are written in lower case.
const pageValue = (group: string, id: string) => `${group.toLowerCase()}-page-${id}`;

/** The value of the first item shown for this text. */
function firstValue(tree: Tree, query: string): string {
  if (!query.trim()) {
    const favourite = favouritePages(tree)[0];
    if (favourite) return pageValue('Favourites', favourite.id);
    const recent = recentPages(tree, 5)[0];
    if (recent) return pageValue('Recently opened', recent.id);
    const notebook = activeNotebooks(tree)[0];
    return notebook ? notebookValue(notebook.id) : '';
  }
  const results = searchTree(tree, query);
  if (results.notebooks[0]) return notebookValue(results.notebooks[0].id);
  if (results.sections[0]) return sectionValue(results.sections[0].id);
  if (results.pages[0]) return pageValue('Pages', results.pages[0].id);
  return '';
}

function Suggestions({ tree, go }: { tree: Tree; go: Go }) {
  const favourites = favouritePages(tree);
  const recent = recentPages(tree, 5);
  return (
    <>
      <PageGroup
        heading="Favourites"
        icon={<Star size={16} aria-hidden />}
        pages={favourites}
        tree={tree}
        go={go}
      />
      <PageGroup
        heading="Recently opened"
        icon={<Clock size={16} aria-hidden />}
        pages={recent}
        tree={tree}
        go={go}
      />
      <NotebookGroup notebooks={activeNotebooks(tree)} go={go} />
    </>
  );
}

function Results({ tree, query, go }: { tree: Tree; query: string; go: Go }) {
  const results = searchTree(tree, query);
  const nothing = !results.notebooks.length && !results.sections.length && !results.pages.length;
  if (nothing) return <p className={styles.empty}>Nothing found.</p>;
  return (
    <>
      <NotebookGroup notebooks={results.notebooks} go={go} />
      {results.sections.length > 0 && (
        <Command.Group heading="Sections" className={styles.group}>
          {results.sections.map((section) => {
            const notebook = tree.notebooks.find((n) => n.id === section.notebookId);
            return (
              <Item
                key={section.id}
                value={sectionValue(section.id)}
                icon={<FolderOpen size={16} aria-hidden />}
                title={section.name}
                detail={notebook?.name}
                onSelect={() => {
                  const page = startPageOfSection(tree, section.id);
                  go(page ? `/page/${page.id}` : `/notebook/${section.notebookId}`);
                }}
              />
            );
          })}
        </Command.Group>
      )}
      <PageGroup
        heading="Pages"
        icon={<FileText size={16} aria-hidden />}
        pages={results.pages}
        tree={tree}
        go={go}
      />
    </>
  );
}

function NotebookGroup({ notebooks, go }: { notebooks: Tree['notebooks']; go: Go }) {
  if (notebooks.length === 0) return null;
  return (
    <Command.Group heading="Notebooks" className={styles.group}>
      {notebooks.map((notebook) => (
        <Item
          key={notebook.id}
          value={notebookValue(notebook.id)}
          icon={<BookOpen size={16} aria-hidden />}
          title={notebook.name}
          detail={
            notebook.archivedAt ? 'archived' : !notebook.showOnRail ? 'hidden from rail' : undefined
          }
          onSelect={() => go(`/notebook/${notebook.id}`)}
        />
      ))}
    </Command.Group>
  );
}

interface PageGroupProps {
  heading: string;
  icon: ReactNode;
  pages: Tree['pages'];
  tree: Tree;
  go: Go;
}

function PageGroup({ heading, icon, pages, tree, go }: PageGroupProps) {
  if (pages.length === 0) return null;
  return (
    <Command.Group heading={heading} className={styles.group}>
      {pages.map((page) => (
        <Item
          key={page.id}
          value={pageValue(heading, page.id)}
          icon={icon}
          title={pageTitle(page)}
          detail={pageLocation(tree, page)}
          onSelect={() => go(`/page/${page.id}`)}
        />
      ))}
    </Command.Group>
  );
}

interface ItemProps {
  value: string;
  icon: ReactNode;
  title: string;
  detail?: string;
  onSelect(): void;
}

function Item({ value, icon, title, detail, onSelect }: ItemProps) {
  return (
    <Command.Item value={value} onSelect={onSelect} className={styles.item}>
      {icon}
      <span className={styles.title}>{title}</span>
      {detail && <span className={styles.detail}>{detail}</span>}
    </Command.Item>
  );
}
