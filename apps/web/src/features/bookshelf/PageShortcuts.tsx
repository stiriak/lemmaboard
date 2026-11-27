/**
 * Favourite pages and recently opened pages, as lists of links (on the bookshelf).
 */
import type { PageSummary, Tree } from '@lemmaboard/schema';
import { Clock, Star } from 'lucide-react';
import { Link } from 'react-router';
import { pageTitle } from '../tree/useTree.ts';
import styles from './PageShortcuts.module.css';

const RECENT_COUNT = 8;

/** "Notebook › Section" for a page. */
export function pageLocation(tree: Tree, page: PageSummary): string {
  const section = tree.sections.find((s) => s.id === page.sectionId);
  const notebook = tree.notebooks.find((n) => n.id === section?.notebookId);
  return [notebook?.name, section?.name].filter(Boolean).join(' › ');
}

export function favouritePages(tree: Tree): PageSummary[] {
  return tree.pages
    .filter((page) => page.favourite)
    .sort((a, b) => pageTitle(a).localeCompare(pageTitle(b)));
}

export function recentPages(tree: Tree, count = RECENT_COUNT): PageSummary[] {
  return tree.pages
    .filter((page) => page.lastOpenedAt)
    .sort((a, b) => (b.lastOpenedAt ?? '').localeCompare(a.lastOpenedAt ?? ''))
    .slice(0, count);
}

export function PageShortcuts({ tree }: { tree: Tree }) {
  const favourites = favouritePages(tree);
  const recent = recentPages(tree);
  if (favourites.length === 0 && recent.length === 0) return null;
  return (
    <div className={styles.columns}>
      {favourites.length > 0 && (
        <PageList
          title="Favourites"
          icon={<Star size={18} aria-hidden />}
          pages={favourites}
          tree={tree}
        />
      )}
      {recent.length > 0 && (
        <PageList
          title="Recently opened"
          icon={<Clock size={18} aria-hidden />}
          pages={recent}
          tree={tree}
        />
      )}
    </div>
  );
}

function PageList(props: {
  title: string;
  icon: React.ReactNode;
  pages: PageSummary[];
  tree: Tree;
}) {
  return (
    <section className={styles.box} aria-label={props.title}>
      <h2 className={styles.title}>
        {props.icon}
        {props.title}
      </h2>
      <ul className={styles.list}>
        {props.pages.map((page) => (
          <li key={page.id}>
            <Link to={`/page/${page.id}`} className={styles.link}>
              <span className={page.title ? '' : styles.untitled}>{pageTitle(page)}</span>
              <span className={styles.location}>{pageLocation(props.tree, page)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
