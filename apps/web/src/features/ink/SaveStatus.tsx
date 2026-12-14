/**
 * "Saved", "Saving…", "Saved on device" (offline, changes waiting), "Offline" (offline, nothing
 * waiting) or "Retrying…", with an icon (never colour alone). The visible texts are short, so the toolbar keeps its rows on the iPad; the tooltip
 * and screen readers get the whole sentence.
 */
import { CircleCheck, CloudOff, CloudUpload, TriangleAlert } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useServerReachable } from '../../api/connection.ts';
import { pageSaver } from './pageInk.ts';
import type { PageSaveState } from './page-saver.ts';
import styles from './PageCanvas.module.css';

interface Shown {
  Icon: LucideIcon;
  text: string;
  /** The whole sentence, if the text is short for it. */
  long?: string;
  problem?: boolean;
}

export function SaveStatus({ state }: { state: PageSaveState }) {
  const online = useServerReachable();
  const { Icon, text, long, problem } = describe(state, pageSaver.isDurable(), online);
  return (
    // role="status": screen readers announce the text when it changes, without moving focus.
    <span
      className={`${styles.status} ${problem ? styles.statusProblem : ''}`}
      role="status"
      data-save-status={state.status}
      title={long ?? text}
      aria-label={long ?? text}
    >
      <Icon size={16} aria-hidden />
      <span aria-hidden>{text}</span>
    </span>
  );
}

function describe(state: PageSaveState, onDevice: boolean, online: boolean): Shown {
  switch (state.status) {
    case 'offline':
      return onDevice
        ? {
            Icon: CloudOff,
            text: 'Saved on device',
            long: 'Offline: saved on this device. Sent when the connection is back.',
          }
        : {
            Icon: CloudOff,
            text: 'Offline',
            long: 'Offline: not saved yet. Keep this tab open until the connection is back.',
            problem: true,
          };
    case 'retrying':
      return {
        Icon: TriangleAlert,
        text: 'Retrying…',
        long: onDevice
          ? 'Saved on this device. The server did not take it yet; trying again.'
          : 'Not saved yet. The server did not take it; trying again.',
        problem: !onDevice,
      };
    case 'saving':
      return { Icon: CloudUpload, text: 'Saving…' };
    case 'saved':
      // Nothing waiting, but offline: "Saved" alone would suggest a connection (owner's test 3).
      if (!online && !state.error) {
        return {
          Icon: CloudOff,
          text: 'Offline',
          long: 'Offline. This page is saved; what you write now is kept on this device until the connection is back.',
        };
      }
      return state.error
        ? { Icon: TriangleAlert, text: `Not saved: ${state.error}`, problem: true }
        : { Icon: CircleCheck, text: 'Saved' };
  }
}
