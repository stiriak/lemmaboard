/**
 * The menu at the right of the top bar: Tags, Layout, Pens, Writing, Paper, Recently deleted, Change
 * password, Log out, and the colour theme (System, Light, Dark; moved here from the top bar to
 * make room for the page title). Layout, Pens, Writing and Paper open as dialogs over the page you are on.
 */

const THEMES = [
  { choice: 'system', label: 'System', Icon: Monitor },
  { choice: 'light', label: 'Light', Icon: Sun },
  { choice: 'dark', label: 'Dark', Icon: Moon },
] as const;
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  Check,
  KeyRound,
  LayoutPanelLeft,
  LogOut,
  Menu,
  Monitor,
  Moon,
  PenLine,
  PenTool,
  StickyNote,
  Sun,
  Tags,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useLogout } from '../features/auth/useCurrentUser.ts';
import { pageSaver } from '../features/ink/pageInk.ts';
import { PensDialog } from '../features/ink/PensDialog.tsx';
import { WritingSettingsDialog } from '../features/ink/WritingSettingsDialog.tsx';
import { LayoutSettingsDialog } from '../features/layout/LayoutSettingsDialog.tsx';
import { PaperSettingsDialog } from '../features/paper/PaperSettingsDialog.tsx';
import { ConfirmDialog } from '../shared/ConfirmDialog.tsx';
import menuStyles from '../shared/Menu.module.css';
import { setThemeChoice, useThemeChoice, type ThemeChoice } from '../theme/theme.ts';
import styles from './AppLayout.module.css';

type DialogName = 'layout' | 'pen' | 'paper' | 'writing' | 'logout';

export function UserMenu() {
  const logout = useLogout();
  const navigate = useNavigate();
  const theme = useThemeChoice();
  const [dialog, setDialog] = useState<DialogName | null>(null);
  const dialogProps = (name: DialogName) => ({
    open: dialog === name,
    onOpenChange: (open: boolean) => setDialog(open ? name : null),
  });
  const logOut = () => logout.mutate(undefined, { onSuccess: () => void navigate('/login') });
  // Logging out deletes this device's copy, including changes the server does not have yet.
  const [waiting, setWaiting] = useState(0);
  const askToLogOut = () => {
    const count = pageSaver.waitingCount();
    setWaiting(count);
    if (count > 0) setDialog('logout');
    else logOut();
  };

  return (
    <>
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
            <DropdownMenu.Item className={menuStyles.item} onSelect={() => setDialog('layout')}>
              <LayoutPanelLeft size={16} aria-hidden />
              Layout
            </DropdownMenu.Item>
            <DropdownMenu.Item className={menuStyles.item} onSelect={() => setDialog('pen')}>
              <PenLine size={16} aria-hidden />
              Pens
            </DropdownMenu.Item>
            <DropdownMenu.Item className={menuStyles.item} onSelect={() => setDialog('writing')}>
              <PenTool size={16} aria-hidden />
              Writing
            </DropdownMenu.Item>
            <DropdownMenu.Item className={menuStyles.item} onSelect={() => setDialog('paper')}>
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
            <DropdownMenu.Label className={menuStyles.label}>Colour theme</DropdownMenu.Label>
            <DropdownMenu.RadioGroup
              value={theme}
              onValueChange={(value) => setThemeChoice(value as ThemeChoice)}
            >
              {THEMES.map(({ choice, label, Icon }) => (
                <DropdownMenu.RadioItem key={choice} value={choice} className={menuStyles.item}>
                  <Icon size={16} aria-hidden />
                  {label}
                  <DropdownMenu.ItemIndicator className={menuStyles.end}>
                    <Check size={16} aria-hidden />
                  </DropdownMenu.ItemIndicator>
                </DropdownMenu.RadioItem>
              ))}
            </DropdownMenu.RadioGroup>
            <DropdownMenu.Separator className={styles.separator} />
            <DropdownMenu.Item className={menuStyles.item} onSelect={askToLogOut}>
              <LogOut size={16} aria-hidden />
              Log out
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <LayoutSettingsDialog {...dialogProps('layout')} />
      <PensDialog {...dialogProps('pen')} />
      <PaperSettingsDialog {...dialogProps('paper')} />
      <WritingSettingsDialog {...dialogProps('writing')} />
      <ConfirmDialog
        {...dialogProps('logout')}
        title="Not everything is on the server yet"
        description={
          `${waiting === 1 ? '1 change is' : `${waiting} changes are`} only saved on this ` +
          'device. Logging out deletes them from this device, and they are lost. To keep them, ' +
          'cancel and wait until the page says “Saved” (it needs a connection).'
        }
        confirmLabel="Log out anyway"
        onConfirm={logOut}
      />
    </>
  );
}
