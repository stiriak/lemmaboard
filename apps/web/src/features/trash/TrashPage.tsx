/**
 * "Recently deleted": deleted notebooks, sections and pages. Bring them back, or delete them
 * for good. Nothing is removed automatically.
 */
import type { TrashItem } from '@lemmaboard/schema';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, FileText, FolderOpen, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api } from '../../api/client.ts';
import { Button } from '../../shared/Button.tsx';
import { ConfirmDialog } from '../../shared/ConfirmDialog.tsx';
import { Message } from '../../shared/Message.tsx';
import screen from '../../shared/Screen.module.css';
import { useToast } from '../../shared/Toast.tsx';
import { TREE_KEY, UNTITLED_PAGE } from '../tree/useTree.ts';
import styles from './TrashPage.module.css';

const TRASH_KEY = ['trash'];
const KIND = {
  notebook: { icon: BookOpen, label: 'Notebook' },
  section: { icon: FolderOpen, label: 'Section' },
  page: { icon: FileText, label: 'Page' },
} as const;

export function TrashPage() {
  const trash = useQuery({ queryKey: TRASH_KEY, queryFn: () => api<TrashItem[]>('/api/v1/trash') });
  const queryClient = useQueryClient();
  const toast = useToast();
  const [deleting, setDeleting] = useState<TrashItem | null>(null);

  const afterChange = {
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: TRASH_KEY });
      void queryClient.invalidateQueries({ queryKey: TREE_KEY });
    },
    onError: (error: Error) => toast.show(error.message),
  };
  const restore = useMutation({
    mutationFn: (item: TrashItem) =>
      api<void>(`/api/v1/trash/${item.kind}/${item.id}/restore`, { method: 'POST' }),
    ...afterChange,
  });
  const deleteForGood = useMutation({
    mutationFn: (item: TrashItem) =>
      api<void>(`/api/v1/trash/${item.kind}/${item.id}`, { method: 'DELETE' }),
    ...afterChange,
  });

  return (
    <div className={screen.screen}>
      <h1>Recently deleted</h1>
      <p className={styles.intro}>
        Deleted notebooks, sections and pages stay here until you delete them for good.
      </p>
      {trash.error && <Message kind="error">{trash.error.message}</Message>}
      {trash.data?.length === 0 && <p className={styles.intro}>Nothing here.</p>}

      <ul className={styles.list}>
        {trash.data?.map((item) => {
          const kind = KIND[item.kind];
          const name = item.name || UNTITLED_PAGE;
          return (
            <li key={item.id} className={styles.item}>
              <kind.icon size={20} aria-hidden />
              <div className={styles.text}>
                <span className={styles.name}>{name}</span>
                <span className={styles.details}>
                  {kind.label}
                  {item.location && ` in ${item.location}`} · deleted{' '}
                  {new Date(item.deletedAt).toLocaleString()}
                </span>
              </div>
              <Button onClick={() => restore.mutate(item)} aria-label={`Restore ${name}`}>
                <RotateCcw size={16} aria-hidden />
                <span>Restore</span>
              </Button>
              <Button
                variant="danger"
                onClick={() => setDeleting(item)}
                aria-label={`Delete ${name} for good`}
              >
                <Trash2 size={16} aria-hidden />
                <span>Delete for good</span>
              </Button>
            </li>
          );
        })}
      </ul>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete “${deleting?.name || UNTITLED_PAGE}” for good?`}
        description={
          deleting?.kind === 'page'
            ? 'The page cannot be brought back afterwards.'
            : 'It and everything in it cannot be brought back afterwards.'
        }
        confirmLabel="Delete for good"
        onConfirm={() => deleting && deleteForGood.mutate(deleting)}
      />
    </div>
  );
}
