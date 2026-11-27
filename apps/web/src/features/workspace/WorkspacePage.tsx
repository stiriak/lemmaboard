/**
 * /page/<id>: the page with its notebook's panels around it.
 * The address can be bookmarked or opened from elsewhere (e.g. Plancil in Phase 9).
 */
import { useParams } from 'react-router';
import { Message } from '../../shared/Message.tsx';
import screen from '../../shared/Screen.module.css';
import { notebookOfPage, useTree } from '../tree/useTree.ts';
import { GoneMessage } from './NotebookRedirect.tsx';
import { PageView } from './PageView.tsx';
import { WorkspaceFrame } from './WorkspaceFrame.tsx';

export function WorkspacePage() {
  const { pageId = '' } = useParams();
  const { data: tree, error } = useTree();
  if (error) {
    return (
      <div className={screen.screen}>
        <Message kind="error">{error.message}</Message>
      </div>
    );
  }
  if (!tree) return <p className={screen.screen}>Loading…</p>;

  const notebook = notebookOfPage(tree, pageId);
  const page = tree.pages.find((p) => p.id === pageId);
  if (!notebook || !page) return <GoneMessage what="page" />;

  return (
    <WorkspaceFrame notebook={notebook} currentPage={page}>
      {/* `key` gives each page a fresh PageView, so nothing of the previous page stays behind. */}
      <PageView key={pageId} page={page} />
    </WorkspaceFrame>
  );
}
