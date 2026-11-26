import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { Message } from '../../shared/Message.tsx';
import { useCurrentUser } from './useCurrentUser.ts';

/** Shows its content only when someone is logged in; otherwise goes to the login screen. */
export function RequireLogin({ children }: { children: ReactNode }) {
  const { data: user, isPending, error } = useCurrentUser();
  const location = useLocation();

  if (isPending) return null; // a fraction of a second; avoids flashing the login screen
  if (error) return <Message kind="error">{error.message}</Message>;
  if (!user) {
    // Remember where the user wanted to go, to return there after logging in.
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  return children;
}
