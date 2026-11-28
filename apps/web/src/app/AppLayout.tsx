import { Search } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link, Outlet } from 'react-router';
import { useWarnUnsaved } from '../features/ink/useWarnUnsaved.ts';
import { useAdoptSharedLayout } from '../features/layout/useSharedLayout.ts';
import { QuickSwitcher } from '../features/switcher/QuickSwitcher.tsx';
import { SHORTCUTS, useShortcut } from '../shared/shortcuts.ts';
import { Logo } from '../shared/Logo.tsx';
import styles from './AppLayout.module.css';
import { TopBarSlotContext } from './TopBarSlot.tsx';
import { UserMenu } from './UserMenu.tsx';

/**
 * The frame around every screen after logging in: top bar, then the screen (<Outlet />).
 * The open page puts its title, star and tags into the top bar (see TopBarSlot.tsx).
 */
export function AppLayout() {
  // Take the layout saved by "Use on all my devices", if it is newer than this device's.
  useAdoptSharedLayout();
  useWarnUnsaved();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  // The slot element, kept in state so screens re-render once it exists.
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  useShortcut(
    SHORTCUTS.quickSwitcher,
    useCallback(() => setSwitcherOpen(true), []),
  );
  return (
    <TopBarSlotContext.Provider value={slot}>
      <div className={styles.layout}>
        <header className={styles.bar}>
          <Link to="/" className={styles.brand}>
            <Logo variant="mark" height={28} />
            <span className={styles.brandName}>Lemmaboard</span>
          </Link>
          <div ref={setSlot} className={styles.slot} />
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
          <UserMenu />
        </header>
        <main className={styles.main}>
          <Outlet />
        </main>
        <QuickSwitcher open={switcherOpen} onOpenChange={setSwitcherOpen} />
      </div>
    </TopBarSlotContext.Provider>
  );
}
