/** "Saving…", "Saved" or "Not saved – retrying", with an icon (never colour alone). */
import { CircleCheck, CloudUpload, TriangleAlert } from 'lucide-react';
import type { PageSaveState } from './page-saver.ts';
import styles from './PageCanvas.module.css';

export function SaveStatus({ state }: { state: PageSaveState }) {
  const [Icon, text, className] =
    state.status === 'retrying'
      ? [TriangleAlert, 'Not saved – retrying', styles.statusProblem]
      : state.status === 'saving'
        ? [CloudUpload, 'Saving…', undefined]
        : state.error
          ? [TriangleAlert, `Not saved: ${state.error}`, styles.statusProblem]
          : [CircleCheck, 'Saved', undefined];
  return (
    // role="status": screen readers announce the text when it changes, without moving focus.
    <span
      className={`${styles.status} ${className ?? ''}`}
      role="status"
      data-save-status={state.status}
    >
      <Icon size={16} aria-hidden />
      <span>{text}</span>
    </span>
  );
}
