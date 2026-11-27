/** Creates a section at the end of a notebook, named "Section N"; returns its ID. */
import { newId, sortKeyBetween, type Notebook } from '@lemmaboard/schema';
import { useCreateSection } from '../tree/actions.ts';
import { sectionsOf, useTree } from '../tree/useTree.ts';

export function useNewSection(notebook: Notebook) {
  const { data: tree } = useTree();
  const createSection = useCreateSection();
  return () => {
    const sections = tree ? sectionsOf(tree, notebook.id) : [];
    const id = newId();
    createSection.mutate({
      id,
      notebookId: notebook.id,
      name: `Section ${sections.length + 1}`,
      colour: notebook.colour,
      sortKey: sortKeyBetween(sections.at(-1)?.sortKey ?? null, null),
    });
    return id;
  };
}
