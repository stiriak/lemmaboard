import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { startDevice } from '../../local/device.ts';
import { Message } from '../../shared/Message.tsx';
import { useCurrentUser } from './useCurrentUser.ts';

/**
 * Shows its content only when someone is logged in; otherwise goes to the login screen.
 * Before showing it, opens the user's storage on this device (a few milliseconds), so nothing
 * drawn can be made before the outbox is ready.
 */
export function RequireLogin({ children }: { children: ReactNode }) {
  const { data: user, isPending, error } = useCurrentUser();
  const location = useLocation();
  const [readyFor, setReadyFor] = useState<string | null>(null);
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    let current = true;
    void startDevice(userId).then(() => current && setReadyFor(userId));
    return () => {
      current = false;
    };
  }, [userId]);

  if (isPending) return null; // a fraction of a second; avoids flashing the login screen
  if (error) return <Message kind="error">{error.message}</Message>;
  if (!user) {
    // Remember where the user wanted to go, to return there after logging in.
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  if (readyFor !== user.id) return null;
  return children;
}
