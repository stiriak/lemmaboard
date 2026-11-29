/**
 * Keyboard and clipboard for the lasso's selection, while a page is open:
 *
 *   Delete / Backspace   delete the selection
 *   Escape               end the selection
 *   Ctrl+C               copy the selection (also to the system clipboard)
 *   Ctrl+V               paste strokes: from the system clipboard if it holds Lemmaboard
 *                        strokes (copied in another tab), otherwise the ones copied in this tab
 *
 * Copy and paste use the browser's `copy` and `paste` events, which may read and write the
 * clipboard without asking. Some browsers (Safari) send no `paste` event when no text field
 * has the focus; then Ctrl+V pastes what was copied in this tab.
 */
import type { InkEngine } from '@lemmaboard/ink-engine';
import { useEffect } from 'react';
import { isTyping } from '../../shared/shortcuts.ts';
import { copyStrokes, strokesFromText, useInkClipboard } from './inkClipboard.ts';

/** How long Ctrl+V waits for the browser's paste event before using this tab's copy (ms). */
const PASTE_EVENT_WAIT_MS = 100;

export function useLassoKeys(engine: InkEngine | null, onPasted: () => void) {
  useEffect(() => {
    if (!engine) return;
    let pasteEventSeen = false;
    let fallback = 0;

    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event.target)) return;
      const ctrl = event.ctrlKey || event.metaKey;
      if ((event.key === 'Delete' || event.key === 'Backspace') && !ctrl) {
        if (engine.selectionCount === 0) return;
        event.preventDefault();
        engine.deleteSelection();
      } else if (event.key === 'Escape') {
        engine.clearSelection();
      } else if (ctrl && event.key.toLowerCase() === 'v') {
        pasteEventSeen = false;
        window.clearTimeout(fallback);
        fallback = window.setTimeout(() => {
          const copied = useInkClipboard.getState().elements;
          if (pasteEventSeen || copied.length === 0) return;
          engine.paste(copied, 'pointer');
          onPasted();
        }, PASTE_EVENT_WAIT_MS);
      }
    };

    const onCopy = (event: ClipboardEvent) => {
      if (isTyping(event.target) || engine.selectionCount === 0 || !event.clipboardData) return;
      event.clipboardData.setData('text/plain', copyStrokes(engine.selectedElements()));
      event.preventDefault(); // our text instead of the (empty) page selection
    };

    const onPaste = (event: ClipboardEvent) => {
      if (isTyping(event.target)) return;
      pasteEventSeen = true;
      // Lemmaboard strokes on the system clipboard (maybe from another tab); anything else
      // (a picture, text from another app) is for Phase 8 and is left alone.
      const pasted = strokesFromText(event.clipboardData?.getData('text/plain') ?? '');
      if (!pasted) return;
      event.preventDefault();
      engine.paste(pasted, 'pointer');
      onPasted();
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('copy', onCopy);
    document.addEventListener('paste', onPaste);
    return () => {
      window.clearTimeout(fallback);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('paste', onPaste);
    };
  }, [engine, onPasted]);
}
