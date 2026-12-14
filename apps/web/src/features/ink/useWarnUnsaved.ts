/**
 * Warns before the tab is closed or reloaded while ink could be lost: changes that are not
 * even on the device yet (written there within milliseconds), or all waiting changes if this
 * browser has no device database (e.g. some private windows).
 */
import { useEffect } from 'react';
import { pageSaver } from './pageInk.ts';

export function useWarnUnsaved() {
  useEffect(() => {
    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (!pageSaver.hasUnwritten()) return;
      // Asks the browser to show its own "Leave site? Changes may not be saved" question.
      event.preventDefault();
    }
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);
}
