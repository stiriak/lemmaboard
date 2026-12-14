/**
 * Every change to notebooks, sections and pages, as hooks for the screens.
 * Each one sends the request and shows the change at once (see useTreeMutation.ts).
 */
import {
  DEFAULT_PAPER_COLOUR,
  DEFAULT_PAPER_SIZE,
  DEFAULT_PAPER_TEMPLATE,
  emptyPageContent,
  paperForNewPage,
  type CreateNotebook,
  type CreatePage,
  type CreateSection,
  type Notebook,
  type Page,
  type PageSummary,
  type Section,
  type UpdateNotebook,
  type UpdateNotebookPrefs,
  type UpdatePage,
  type UpdateSection,
  type Tree,
  type UserSettings,
} from '@lemmaboard/schema';
import { api } from '../../api/client.ts';
import { queryClient } from '../../api/queryClient.ts';
import { SETTINGS_KEY } from '../layout/useSharedLayout.ts';
import { TREE_KEY } from './useTree.ts';
import { replaceById, useTreeMutation } from './useTreeMutation.ts';

const now = () => new Date().toISOString();

// ── Notebooks ──────────────────────────────────────────────────────────────

export function useCreateNotebook() {
  return useTreeMutation({
    request: (input: CreateNotebook) =>
      api<Notebook>('/api/v1/notebooks', { method: 'POST', body: input }),
    apply: (tree, input) => ({
      ...tree,
      notebooks: [
        ...tree.notebooks.filter((notebook) => notebook.id !== input.id),
        {
          id: input.id,
          name: input.name.trim(),
          colour: input.colour,
          sortKey: input.sortKey,
          defaultTemplate: input.defaultTemplate ?? DEFAULT_PAPER_TEMPLATE,
          defaultSize: input.defaultSize ?? DEFAULT_PAPER_SIZE,
          defaultPaperColour: input.defaultPaperColour ?? DEFAULT_PAPER_COLOUR,
          archivedAt: null,
          railLabel: null,
          showOnRail: input.showOnRail ?? true,
          pinned: false,
          lastPageId: null,
          lastOpenedAt: null,
        },
      ],
    }),
  });
}

export function useUpdateNotebook() {
  return useTreeMutation({
    request: ({ id, changes }: { id: string; changes: UpdateNotebook }) =>
      api<Notebook>(`/api/v1/notebooks/${id}`, { method: 'PATCH', body: changes }),
    apply: (tree, { id, changes: { archived, ...changes } }) => ({
      ...tree,
      notebooks: replaceById(tree.notebooks, id, (notebook) => ({
        ...notebook,
        ...changes,
        archivedAt: archived === undefined ? notebook.archivedAt : archived ? now() : null,
      })),
    }),
  });
}

export function useUpdateNotebookPrefs() {
  return useTreeMutation({
    request: ({ id, changes }: { id: string; changes: UpdateNotebookPrefs }) =>
      api<Notebook>(`/api/v1/notebooks/${id}/prefs`, { method: 'PATCH', body: changes }),
    apply: (tree, { id, changes }) => ({
      ...tree,
      notebooks: replaceById(tree.notebooks, id, (notebook) => ({ ...notebook, ...changes })),
    }),
  });
}

/** Moves a notebook to the trash; it disappears with everything inside it. */
export function useDeleteNotebook() {
  return useTreeMutation({
    request: (id: string) => api<void>(`/api/v1/notebooks/${id}`, { method: 'DELETE' }),
    apply: (tree, id) => {
      const sectionIds = new Set(tree.sections.filter((s) => s.notebookId === id).map((s) => s.id));
      return {
        ...tree,
        notebooks: tree.notebooks.filter((notebook) => notebook.id !== id),
        sections: tree.sections.filter((section) => !sectionIds.has(section.id)),
        pages: tree.pages.filter((page) => !sectionIds.has(page.sectionId)),
      };
    },
  });
}

// ── Sections ───────────────────────────────────────────────────────────────

export function useCreateSection() {
  return useTreeMutation({
    request: (input: CreateSection) =>
      api<Section>('/api/v1/sections', { method: 'POST', body: input }),
    apply: (tree, input) => ({
      ...tree,
      sections: [
        ...tree.sections.filter((section) => section.id !== input.id),
        { ...input, name: input.name.trim() },
      ],
    }),
  });
}

export function useUpdateSection() {
  return useTreeMutation({
    request: ({ id, changes }: { id: string; changes: UpdateSection }) =>
      api<Section>(`/api/v1/sections/${id}`, { method: 'PATCH', body: changes }),
    apply: (tree, { id, changes }) => ({
      ...tree,
      sections: replaceById(tree.sections, id, (section) => ({ ...section, ...changes })),
    }),
  });
}

export function useDeleteSection() {
  return useTreeMutation({
    request: (id: string) => api<void>(`/api/v1/sections/${id}`, { method: 'DELETE' }),
    apply: (tree, id) => ({
      ...tree,
      sections: tree.sections.filter((section) => section.id !== id),
      pages: tree.pages.filter((page) => page.sectionId !== id),
    }),
  });
}

// ── Pages ──────────────────────────────────────────────────────────────────

export function useCreatePage() {
  return useTreeMutation({
    request: (input: CreatePage) =>
      api<PageSummary>('/api/v1/pages', { method: 'POST', body: input }),
    apply: (tree, input) => {
      // Paper not given: from the notebook or the user's own paper (Settings → Paper), as on
      // the server.
      const section = tree.sections.find((s) => s.id === input.sectionId);
      const notebook = tree.notebooks.find((n) => n.id === section?.notebookId);
      const paper = paperForNewPage(
        notebook ?? {
          defaultTemplate: DEFAULT_PAPER_TEMPLATE,
          defaultSize: DEFAULT_PAPER_SIZE,
          defaultPaperColour: DEFAULT_PAPER_COLOUR,
        },
        queryClient.getQueryData<UserSettings>(SETTINGS_KEY)?.newPagePaper,
      );
      const page: PageSummary = {
        id: input.id,
        sectionId: input.sectionId,
        title: input.title.trim(),
        sortKey: input.sortKey,
        template: input.template ?? paper.template,
        size: input.size ?? paper.size,
        paperColour: input.paperColour ?? paper.colour,
        tagIds: [],
        favourite: false,
        lastOpenedAt: null,
        updatedAt: now(),
      };
      return { ...tree, pages: [...tree.pages.filter((p) => p.id !== input.id), page] };
    },
    // The new page's content is empty: put it in memory too, so opening the page right away
    // does not ask the server for a page it may not have saved yet.
    alsoApply: (queryClient, input) => {
      const tree = queryClient.getQueryData<Tree>(TREE_KEY);
      const summary = tree?.pages.find((p) => p.id === input.id);
      const section = tree?.sections.find((s) => s.id === input.sectionId);
      if (!summary || !section) return;
      const full: Page = {
        ...summary,
        notebookId: section.notebookId,
        content: emptyPageContent(),
        revision: 1,
      };
      queryClient.setQueryData(['page', input.id], full);
    },
  });
}

export function useUpdatePage() {
  return useTreeMutation({
    request: ({ id, changes }: { id: string; changes: UpdatePage }) =>
      api<PageSummary>(`/api/v1/pages/${id}`, { method: 'PATCH', body: changes }),
    apply: (tree, { id, changes }) => ({
      ...tree,
      pages: replaceById(tree.pages, id, (page) => ({ ...page, ...changes, updatedAt: now() })),
    }),
  });
}

export function useDeletePage() {
  return useTreeMutation({
    request: (id: string) => api<void>(`/api/v1/pages/${id}`, { method: 'DELETE' }),
    apply: (tree, id) => ({ ...tree, pages: tree.pages.filter((page) => page.id !== id) }),
  });
}

/** Remembers that a page was opened (recent pages; the notebook reopens here). */
export function useMarkPageOpened() {
  return useTreeMutation({
    request: (pageId: string) => api<void>(`/api/v1/pages/${pageId}/opened`, { method: 'POST' }),
    quietOffline: true,
    apply: (tree, pageId) => {
      const page = tree.pages.find((p) => p.id === pageId);
      const section = page && tree.sections.find((s) => s.id === page.sectionId);
      const time = now();
      return {
        ...tree,
        pages: replaceById(tree.pages, pageId, (p) => ({ ...p, lastOpenedAt: time })),
        notebooks: section
          ? replaceById(tree.notebooks, section.notebookId, (n) => ({
              ...n,
              lastPageId: pageId,
              lastOpenedAt: time,
            }))
          : tree.notebooks,
      };
    },
  });
}
