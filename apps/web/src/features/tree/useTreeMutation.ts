/**
 * Changes to the tree, shown at once ("optimistic"): the screen changes at the moment of the
 * click, before the server has answered. If the server refuses, the change is undone and the
 * error is shown. On slow school Wi-Fi this keeps the app feeling quick.
 */
import type { Tree } from '@lemmaboard/schema';
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { isNetworkError } from '../../api/client.ts';
import { useToast } from '../../shared/Toast.tsx';
import { TREE_KEY } from './useTree.ts';

interface TreeMutationOptions<Input> {
  /** Sends the change to the server. */
  request: (input: Input) => Promise<unknown>;
  /**
   * Applies the same change to the tree in memory. Must not modify `tree` itself, and applying it
   * twice must give the same result as once (e.g. "create" does not add an item that is there).
   */
  apply: (tree: Tree, input: Input) => Tree;
  /** Anything else to put in memory at once (e.g. the empty content of a new page). */
  alsoApply?: (queryClient: QueryClient, input: Input) => void;
  /**
   * Offline, keep the change on screen and say nothing: for small things that only matter
   * next time (e.g. "page opened"), where a message on every page change would be noise.
   */
  quietOffline?: boolean;
}

/** What is sent to the mutation: the input, and the tree before the change (to undo it). */
interface Change<Input> {
  input: Input;
  before: Tree | undefined;
}

export function useTreeMutation<Input>({
  request,
  apply,
  alsoApply,
  quietOffline = false,
}: TreeMutationOptions<Input>) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const mutation = useMutation({
    // All tree changes share this key, so we can ask "are other changes still under way?".
    mutationKey: TREE_KEY,
    // ...and are sent one after another, in the order they were made. So a new page is saved
    // on the server before e.g. "page opened" or a title change for it arrives there.
    scope: { id: 'tree' },
    // Always tried at once, also offline: then they fail and say so ("needs a connection").
    // Otherwise React Query would hold them until the connection is back (depending on what
    // the browser reports), and the page saver, which lets them go first, would wait too.
    networkMode: 'always',
    mutationFn: (change: Change<Input>) => request(change.input),
    onError: (error, change) => {
      if (quietOffline && isNetworkError(error)) return;
      if (change.before) queryClient.setQueryData(TREE_KEY, change.before);
      toast.show(`Not saved: ${error.message}`);
    },
    onSettled: () => {
      // When the last of several quick changes is done, load the tree from the server once, so
      // the screen ends up exactly as saved. (A reload that started while a change was on its
      // way could otherwise have brought back the old data.)
      if (queryClient.isMutating({ mutationKey: TREE_KEY }) === 1) {
        void queryClient.invalidateQueries({ queryKey: TREE_KEY });
      }
    },
  });

  /**
   * Changes the tree in memory right now (in the same moment as the click, so e.g. a new page
   * already exists when the app switches to it), then sends the request.
   */
  function start(input: Input): Change<Input> {
    const before = queryClient.getQueryData<Tree>(TREE_KEY);
    // A reload already under way would bring back data without this change. Cancel it; that
    // puts back the data from before the reload, so the change is then applied once more.
    // (`apply` gives the same result when applied twice.)
    const reloading = queryClient.getQueryState(TREE_KEY)?.fetchStatus === 'fetching';
    if (before) queryClient.setQueryData(TREE_KEY, apply(before, input));
    if (reloading) {
      void queryClient.cancelQueries({ queryKey: TREE_KEY }).then(() => {
        const now = queryClient.getQueryData<Tree>(TREE_KEY);
        if (now) queryClient.setQueryData(TREE_KEY, apply(now, input));
      });
    }
    alsoApply?.(queryClient, input);
    return { input, before };
  }

  return {
    mutate: (input: Input) => mutation.mutate(start(input)),
    /** Like mutate, but waits for the server (for steps that depend on each other). */
    mutateAsync: (input: Input) => mutation.mutateAsync(start(input)),
  };
}

/** Replaces the item with the given ID in a list (returns a new list). */
export function replaceById<T extends { id: string }>(
  items: readonly T[],
  id: string,
  change: (item: T) => T,
): T[] {
  return items.map((item) => (item.id === id ? change(item) : item));
}
