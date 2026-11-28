/**
 * Changes to a page's content, as the browser sends them (POST /api/v1/pages/:id/changes).
 *
 * The browser sends *changes* ("add this stroke", "remove that one") instead of the whole
 * page. Requests stay small, and two devices drawing on the same page never overwrite each
 * other. Every change is safe to repeat: adding an element that is already there, removing one
 * that is gone, or replacing one that is gone does nothing. So a request that is sent again
 * after a network error is harmless.
 *
 *   add      a new element (a stroke drawn, or put back by undo)
 *   remove   an element (erased, deleted, or taken back by undo)
 *   replace  an element by a changed version with the same ID (moved, resized, recoloured)
 */
import { z } from 'zod';
import { elementSchema, type Element } from './elements.ts';
import { idSchema } from './ids.ts';
import type { PageContent } from './page-content.ts';

export const pageChangeSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('add'), element: elementSchema }),
  z.object({ op: z.literal('remove'), id: idSchema }),
  z.object({ op: z.literal('replace'), element: elementSchema }),
]);

export type PageChange = z.infer<typeof pageChangeSchema>;

export const MAX_CHANGES_PER_REQUEST = 500;

export const pageChangesRequestSchema = z.object({
  changes: z.array(pageChangeSchema).min(1).max(MAX_CHANGES_PER_REQUEST),
});

export const pageChangesResponseSchema = z.object({ revision: z.number().int() });

/**
 * Applies changes to page content and returns the new content (the input is not changed).
 * Used by the server when saving and by the browser to keep its copy up to date.
 */
export function applyPageChanges(
  content: PageContent,
  changes: readonly PageChange[],
): PageContent {
  const elements = new Map<string, Element>(content.elements.map((e) => [e.id, e]));
  for (const change of changes) {
    if (change.op === 'add') {
      if (!elements.has(change.element.id)) elements.set(change.element.id, change.element);
    } else if (change.op === 'replace') {
      // Only an element that is still there; one erased meanwhile (another device) stays gone.
      if (elements.has(change.element.id)) elements.set(change.element.id, change.element);
    } else {
      elements.delete(change.id);
    }
  }
  // A Map keeps the order in which keys were added, so existing elements keep their places.
  return { ...content, elements: [...elements.values()] };
}
