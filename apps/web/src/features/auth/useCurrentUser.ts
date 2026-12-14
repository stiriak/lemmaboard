/**
 * Who is logged in, shared by every screen. TanStack Query fetches it once from
 * /api/v1/auth/me and keeps the answer, so screens do not each ask the server again.
 */
import type { ChangePasswordRequest, CurrentUser, LoginRequest } from '@lemmaboard/schema';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, api } from '../../api/client.ts';
import { forgetDevice } from '../../local/device.ts';

const ME = ['auth', 'me'];

/** The user, or null when nobody is logged in. */
export function useCurrentUser() {
  return useQuery({
    queryKey: ME,
    queryFn: async (): Promise<CurrentUser | null> => {
      try {
        return await api<CurrentUser>('/api/v1/auth/me');
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: LoginRequest) =>
      api<CurrentUser>('/api/v1/auth/login', { method: 'POST', body: request }),
    onSuccess: (user) => queryClient.setQueryData(ME, user),
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api<void>('/api/v1/auth/logout', { method: 'POST' }),
    // Forget everything loaded for this user (in memory and on this device: shared school
    // iPads), then mark "nobody logged in".
    onSuccess: async () => {
      await forgetDevice();
      queryClient.clear();
      queryClient.setQueryData(ME, null);
    },
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (request: ChangePasswordRequest) =>
      api<void>('/api/v1/auth/password', { method: 'POST', body: request }),
  });
}
