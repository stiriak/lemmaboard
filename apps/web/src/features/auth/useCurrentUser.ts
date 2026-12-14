/**
 * Who is logged in, shared by every screen. TanStack Query fetches it once from
 * /api/v1/auth/me and keeps the answer, so screens do not each ask the server again.
 */
import {
  currentUserSchema,
  type ChangePasswordRequest,
  type CurrentUser,
  type LoginRequest,
} from '@lemmaboard/schema';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, api, isNetworkError } from '../../api/client.ts';
import { forgetDevice } from '../../local/device.ts';

const ME = ['auth', 'me'];

/**
 * Who was logged in last on this device. Without a connection the server cannot say, and the
 * app then starts for this user (with their notes from the device database). Removed when
 * logging out or when the server says nobody is logged in.
 */
const LAST_USER = 'lemmaboard.lastUser';

function rememberUser(user: CurrentUser | null) {
  if (user) localStorage.setItem(LAST_USER, JSON.stringify(user));
  else localStorage.removeItem(LAST_USER);
}

function lastUser(): CurrentUser | null {
  try {
    return currentUserSchema.parse(JSON.parse(localStorage.getItem(LAST_USER) ?? 'null'));
  } catch {
    return null;
  }
}

/** The user, or null when nobody is logged in. */
export function useCurrentUser() {
  return useQuery({
    queryKey: ME,
    queryFn: async (): Promise<CurrentUser | null> => {
      try {
        const user = await api<CurrentUser>('/api/v1/auth/me');
        rememberUser(user);
        return user;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          rememberUser(null);
          return null;
        }
        // Offline: the user last logged in here, if any (else the error is shown).
        const user = isNetworkError(error) ? lastUser() : null;
        if (user) return user;
        throw error;
      }
    },
    staleTime: 5 * 60 * 1000,
    retry: false,
    // Also offline (React Query would otherwise wait for the connection).
    networkMode: 'always',
  });
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: LoginRequest) =>
      api<CurrentUser>('/api/v1/auth/login', { method: 'POST', body: request }),
    onSuccess: (user) => {
      rememberUser(user);
      queryClient.setQueryData(ME, user);
    },
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api<void>('/api/v1/auth/logout', { method: 'POST' }),
    // Forget everything loaded for this user (in memory and on this device: shared school
    // iPads), then mark "nobody logged in".
    onSuccess: async () => {
      rememberUser(null);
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
