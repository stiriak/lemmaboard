/**
 * Warns before the tab is closed or reloaded while ink is still being saved. (From Phase 3b on,
 * ink is kept on the device first, and this warning is no longer needed.)
 */
import { useEffect } from 'react';
import { pageSaver } from './pageInk.ts';

export function useWarnUnsaved() {
  useEffect(() => {
    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (!pageSaver.hasUnsaved()) return;
      // Asks the browser to show its own "Leave site? Changes may not be saved" question.
      event.preventDefault();
    }
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);
}
