/**
 * /notebook/<id>: opens the notebook at the page used last (or its first page).
 */
import { Link, Navigate, useParams } from 'react-router';
import { Message } from '../../shared/Message.tsx';
import screen from '../../shared/Screen.module.css';
import { startPageOf, useTree } from '../tree/useTree.ts';
import { EmptyNotebook } from './EmptyNotebook.tsx';

export function NotebookRedirect() {
  const { notebookId } = useParams();
  const { data: tree, error } = useTree();
  if (error)
    return (
      <div className={screen.screen}>
        <Message kind="error">{error.message}</Message>
      </div>
    );
  if (!tree) return <p className={screen.screen}>Loading…</p>;

  const notebook = tree.notebooks.find((n) => n.id === notebookId);
  if (!notebook) return <GoneMessage what="notebook" />;
  const page = startPageOf(tree, notebook);
  if (!page) return <EmptyNotebook notebook={notebook} />;
  return <Navigate to={`/page/${page.id}`} replace />;
}

export function GoneMessage({ what }: { what: 'notebook' | 'page' }) {
  return (
    <div className={screen.screen}>
      <h1>This {what} is not here</h1>
      <p>It may have been deleted (see Recently deleted in the menu), or the link is wrong.</p>
      <p>
        <Link to="/">Go to your notebooks</Link>
      </p>
    </div>
  );
}
