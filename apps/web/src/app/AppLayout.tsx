import { KeyRound, LogOut } from 'lucide-react';
import { Link, Outlet, useNavigate } from 'react-router';
import { useLogout } from '../features/auth/useCurrentUser.ts';
import { Button } from '../shared/Button.tsx';
import { Logo } from '../shared/Logo.tsx';
import { ThemeSwitch } from '../theme/ThemeSwitch.tsx';
import styles from './AppLayout.module.css';

/** The frame around every screen after logging in: top bar, then the screen (<Outlet />). */
export function AppLayout() {
  const logout = useLogout();
  const navigate = useNavigate();

  return (
    <div className={styles.layout}>
      <header className={styles.bar}>
        <Link to="/" className={styles.brand}>
          <Logo variant="mark" height={28} />
          <span>Lemmaboard</span>
        </Link>
        <span className={styles.spacer} />
        <ThemeSwitch />
        <Link to="/settings/password" className={styles.link}>
          <KeyRound size={18} aria-hidden />
          <span className={styles.linkLabel}>Change password</span>
        </Link>
        <Button
          variant="plain"
          onClick={() => logout.mutate(undefined, { onSuccess: () => navigate('/login') })}
          disabled={logout.isPending}
        >
          <LogOut size={18} aria-hidden />
          <span className={styles.linkLabel}>Log out</span>
        </Button>
      </header>
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  );
}
