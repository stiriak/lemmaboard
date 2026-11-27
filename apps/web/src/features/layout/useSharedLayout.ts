/**
 * "Use on all my devices": the server keeps one copy of the layout. On start, this device takes
 * it if it is newer than the device's own last change (see shouldAdoptShared).
 */
import type { SharedLayout, UserSettings } from '@lemmaboard/schema';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { api } from '../../api/client.ts';
import { shouldAdoptShared } from './layout-logic.ts';
import { useLayoutStore } from './layoutStore.ts';

export const SETTINGS_KEY = ['settings'];

export function useUserSettings() {
  return useQuery({ queryKey: SETTINGS_KEY, queryFn: () => api<UserSettings>('/api/v1/settings') });
}

/** Put this once in the app frame: it applies a newer shared layout when settings load. */
export function useAdoptSharedLayout() {
  const { data: settings } = useUserSettings();
  useEffect(() => {
    const store = useLayoutStore.getState();
    if (shouldAdoptShared(store, settings?.sharedLayout))
      store.adoptShared(settings!.sharedLayout!);
  }, [settings]);
}

/** Saves this device's layout as the one for all devices. */
export function useShareLayout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api<SharedLayout>('/api/v1/settings/shared-layout', {
        method: 'PUT',
        body: { layout: useLayoutStore.getState().layout },
      }),
    onSuccess: (shared) => {
      // This device now has exactly the shared layout, saved at the server's time.
      useLayoutStore.getState().adoptShared(shared);
      queryClient.setQueryData<UserSettings>(SETTINGS_KEY, (old) => ({
        ...old,
        sharedLayout: shared,
      }));
    },
  });
}
