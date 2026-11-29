/**
 * Copy and paste of strokes selected with the lasso.
 *
 * The copied strokes are kept here in memory (so Paste works on any page of this tab, on every
 * browser) and also put on the system clipboard as JSON text, so pasting into another tab or
 * window of Lemmaboard works too. The JSON holds them as page content with its `schemaVersion`,
 * and pasting runs the same check and upgrade as loading a page (`migratePageContent`): text
 * from the clipboard can be anything.
 *
 * Pasting pictures and text from other apps comes in Phase 8.
 */
import { emptyPageContent, migratePageContent, type Element } from '@lemmaboard/schema';
import { create } from 'zustand';

/** Marks our JSON among everything else that may be on the clipboard. */
const MARKER = 'lemmaboard-ink';

interface ClipboardState {
  /** The strokes copied last in this tab; empty until something is copied. */
  elements: readonly Element[];
}

export const useInkClipboard = create<ClipboardState>(() => ({ elements: [] }));

/** Keeps the strokes for Paste and returns the text for the system clipboard. */
export function copyStrokes(elements: readonly Element[]): string {
  useInkClipboard.setState({ elements });
  return JSON.stringify({ [MARKER]: { ...emptyPageContent(), elements } });
}

/** Also puts the text on the system clipboard (for the Copy button; may be refused). */
export function copyStrokesToSystem(elements: readonly Element[]): void {
  const text = copyStrokes(elements);
  navigator.clipboard?.writeText(text).catch(() => {
    // Not allowed here: Paste still works in this tab from memory.
  });
}

/** The strokes in clipboard text, or null when it holds none (or anything broken). */
export function strokesFromText(text: string): Element[] | null {
  if (!text.includes(MARKER)) return null; // quick: most clipboard text is not ours
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== 'object' || parsed === null || !(MARKER in parsed)) return null;
    const { elements } = migratePageContent((parsed as Record<string, unknown>)[MARKER]);
    return elements.length > 0 ? elements : null;
  } catch {
    return null;
  }
}
