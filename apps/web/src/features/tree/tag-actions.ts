/**
 * Changes to tags, shown at once like the other tree changes (see useTreeMutation.ts).
 */
import type { CreateTag, PageSummary, Tag, UpdateTag } from '@lemmaboard/schema';
import { api } from '../../api/client.ts';
import { replaceById, useTreeMutation } from './useTreeMutation.ts';

const byName = (a: Tag, b: Tag) => a.name.localeCompare(b.name);

export function useCreateTag() {
  return useTreeMutation({
    request: (input: CreateTag) => api<Tag>('/api/v1/tags', { method: 'POST', body: input }),
    apply: (tree, input) => ({
      ...tree,
      tags: [
        ...tree.tags.filter((tag) => tag.id !== input.id),
        { ...input, name: input.name.trim() },
      ].sort(byName),
    }),
  });
}

export function useUpdateTag() {
  return useTreeMutation({
    request: ({ id, changes }: { id: string; changes: UpdateTag }) =>
      api<Tag>(`/api/v1/tags/${id}`, { method: 'PATCH', body: changes }),
    apply: (tree, { id, changes }) => ({
      ...tree,
      tags: replaceById(tree.tags, id, (tag) => ({ ...tag, ...changes })).sort(byName),
    }),
  });
}

/** Deletes a tag for good; it disappears from every page. */
export function useDeleteTag() {
  return useTreeMutation({
    request: (id: string) => api<void>(`/api/v1/tags/${id}`, { method: 'DELETE' }),
    apply: (tree, id) => ({
      ...tree,
      tags: tree.tags.filter((tag) => tag.id !== id),
      pages: tree.pages.map((page) => ({
        ...page,
        tagIds: page.tagIds.filter((tagId) => tagId !== id),
      })),
    }),
  });
}

/** Sets all tags of a page at once. */
export function useSetPageTags() {
  return useTreeMutation({
    request: ({ pageId, tagIds }: { pageId: string; tagIds: string[] }) =>
      api<PageSummary>(`/api/v1/pages/${pageId}/tags`, { method: 'PUT', body: { tagIds } }),
    apply: (tree, { pageId, tagIds }) => ({
      ...tree,
      pages: replaceById(tree.pages, pageId, (page) => ({ ...page, tagIds })),
    }),
  });
}
