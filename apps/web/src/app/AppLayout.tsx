import { Search } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link, Outlet } from 'react-router';
import { useWarnUnsaved } from '../features/ink/useWarnUnsaved.ts';
import { useAdoptSharedLayout } from '../features/layout/useSharedLayout.ts';
import { QuickSwitcher } from '../features/switcher/QuickSwitcher.tsx';
import { SHORTCUTS, useShortcut } from '../shared/shortcuts.ts';
import { Logo } from '../shared/Logo.tsx';
import { ThemeSwitch } from '../theme/ThemeSwitch.tsx';
import styles from './AppLayout.module.css';
import { UserMenu } from './UserMenu.tsx';

/** The frame around every screen after logging in: top bar, then the screen (<Outlet />). */
export function AppLayout() {
  // Take the layout saved by "Use on all my devices", if it is newer than this device's.
  useAdoptSharedLayout();
  useWarnUnsaved();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  useShortcut(
    SHORTCUTS.quickSwitcher,
    useCallback(() => setSwitcherOpen(true), []),
  );
  return (
    <div className={styles.layout}>
      <header className={styles.bar}>
        <Link to="/" className={styles.brand}>
          <Logo variant="mark" height={28} />
          <span>Lemmaboard</span>
        </Link>
        <span className={styles.spacer} />
        <button
          className={styles.link}
          onClick={() => setSwitcherOpen(true)}
          aria-label={`Go to (${SHORTCUTS.quickSwitcher.label})`}
          title={`Go to (${SHORTCUTS.quickSwitcher.label})`}
        >
          <Search size={18} aria-hidden />
          <span className={styles.linkLabel}>Go to</span>
          <kbd className={styles.kbd}>{SHORTCUTS.quickSwitcher.label}</kbd>
        </button>
        <ThemeSwitch />
        <UserMenu />
      </header>
      <main className={styles.main}>
        <Outlet />
      </main>
      <QuickSwitcher open={switcherOpen} onOpenChange={setSwitcherOpen} />
    </div>
  );
}
