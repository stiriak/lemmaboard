import { CircleAlert, CircleCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import styles from './Message.module.css';

/**
 * An error or success notice. It always has an icon as well as a colour, so it is
 * clear without seeing colours (spec feature 11), and screen readers announce it.
 */
export function Message({ kind, children }: { kind: 'error' | 'success'; children: ReactNode }) {
  const Icon = kind === 'error' ? CircleAlert : CircleCheck;
  return (
    <div
      className={`${styles.message} ${styles[kind]}`}
      role={kind === 'error' ? 'alert' : 'status'}
    >
      <Icon className={styles.icon} size={18} aria-hidden />
      <span>{children}</span>
    </div>
  );
}
