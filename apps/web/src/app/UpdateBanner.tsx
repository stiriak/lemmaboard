/** "New version ready: Reload", shown when the service worker has a new version waiting. */
import { RefreshCw } from 'lucide-react';
import { Button } from '../shared/Button.tsx';
import { reloadWithNewVersion, useUpdateState } from './serviceWorker.ts';
import styles from './UpdateBanner.module.css';

export function UpdateBanner() {
  const waiting = useUpdateState((state) => state.waiting);
  if (!waiting) return null;
  return (
    <div className={styles.banner} role="status">
      <RefreshCw size={18} aria-hidden />
      <span>New version of Lemmaboard ready</span>
      <Button onClick={reloadWithNewVersion}>Reload</Button>
    </div>
  );
}
