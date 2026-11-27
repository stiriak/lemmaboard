/**
 * Changes to the tree, shown at once ("optimistic"): the screen changes before the server has
 * answered. If the server refuses, the change is undone and the error is shown. On slow school
 * Wi-Fi this keeps the app feeling quick.
 */
import type { Tree } from '@lemmaboard/schema';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '../../shared/Toast.tsx';
import { TREE_KEY } from './useTree.ts';

interface TreeMutationOptions<Input> {
  /** Sends the change to the server. */
  request: (input: Input) => Promise<unknown>;
  /** Applies the same change to the tree in memory (must not modify `tree` itself). */
  apply: (tree: Tree, input: Input) => Tree;
  /** Reload the tree from the server afterwards (for changes the browser cannot fully predict). */
  reload?: boolean;
}

export function useTreeMutation<Input>({ request, apply, reload }: TreeMutationOptions<Input>) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: request,
    onMutate: async (input: Input) => {
      // Stop a reload that is under way, so it cannot overwrite our change with old data.
      await queryClient.cancelQueries({ queryKey: TREE_KEY });
      const before = queryClient.getQueryData<Tree>(TREE_KEY);
      if (before) queryClient.setQueryData(TREE_KEY, apply(before, input));
      return { before };
    },
    onError: (error, _input, context) => {
      if (context?.before) queryClient.setQueryData(TREE_KEY, context.before);
      toast.show(`Not saved: ${error.message}`);
    },
    onSettled: () => {
      if (reload) void queryClient.invalidateQueries({ queryKey: TREE_KEY });
    },
  });
}

/** Replaces the item with the given ID in a list (returns a new list). */
export function replaceById<T extends { id: string }>(
  items: readonly T[],
  id: string,
  change: (item: T) => T,
): T[] {
  return items.map((item) => (item.id === id ? change(item) : item));
}
