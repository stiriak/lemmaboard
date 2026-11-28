/**
 * The menu at the right of the top bar: Tags, Layout, Recently deleted, Change password, Log out.
 */
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  KeyRound,
  LayoutPanelLeft,
  LogOut,
  Menu,
  PenLine,
  StickyNote,
  Tags,
  Trash2,
} from 'lucide-react';
import { useNavigate } from 'react-router';
import { useLogout } from '../features/auth/useCurrentUser.ts';
import menuStyles from '../shared/Menu.module.css';
import styles from './AppLayout.module.css';

export function UserMenu() {
  const logout = useLogout();
  const navigate = useNavigate();

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className={styles.link}>
        <Menu size={18} aria-hidden />
        <span className={styles.linkLabel}>Menu</span>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className={menuStyles.content} align="end" sideOffset={4}>
          <DropdownMenu.Item className={menuStyles.item} onSelect={() => void navigate('/tags')}>
            <Tags size={16} aria-hidden />
            Tags
          </DropdownMenu.Item>
          <DropdownMenu.Item
            className={menuStyles.item}
            onSelect={() => void navigate('/settings/layout')}
          >
            <LayoutPanelLeft size={16} aria-hidden />
            Layout
          </DropdownMenu.Item>
          <DropdownMenu.Item
            className={menuStyles.item}
            onSelect={() => void navigate('/settings/pen')}
          >
            <PenLine size={16} aria-hidden />
            Pen
          </DropdownMenu.Item>
          <DropdownMenu.Item
            className={menuStyles.item}
            onSelect={() => void navigate('/settings/paper')}
          >
            <StickyNote size={16} aria-hidden />
            Paper
          </DropdownMenu.Item>
          <DropdownMenu.Item
            className={menuStyles.item}
            onSelect={() => void navigate('/settings/trash')}
          >
            <Trash2 size={16} aria-hidden />
            Recently deleted
          </DropdownMenu.Item>
          <DropdownMenu.Item
            className={menuStyles.item}
            onSelect={() => void navigate('/settings/password')}
          >
            <KeyRound size={16} aria-hidden />
            Change password
          </DropdownMenu.Item>
          <DropdownMenu.Separator className={styles.separator} />
          <DropdownMenu.Item
            className={menuStyles.item}
            onSelect={() => logout.mutate(undefined, { onSuccess: () => void navigate('/login') })}
          >
            <LogOut size={16} aria-hidden />
            Log out
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
