import { Link, Outlet } from 'react-router';
import { useAdoptSharedLayout } from '../features/layout/useSharedLayout.ts';
import { Logo } from '../shared/Logo.tsx';
import { ThemeSwitch } from '../theme/ThemeSwitch.tsx';
import styles from './AppLayout.module.css';
import { UserMenu } from './UserMenu.tsx';

/** The frame around every screen after logging in: top bar, then the screen (<Outlet />). */
export function AppLayout() {
  // Take the layout saved by "Use on all my devices", if it is newer than this device's.
  useAdoptSharedLayout();
  return (
    <div className={styles.layout}>
      <header className={styles.bar}>
        <Link to="/" className={styles.brand}>
          <Logo variant="mark" height={28} />
          <span>Lemmaboard</span>
        </Link>
        <span className={styles.spacer} />
        <ThemeSwitch />
        <UserMenu />
      </header>
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  );
}
