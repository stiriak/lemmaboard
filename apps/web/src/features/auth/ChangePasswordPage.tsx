import { MIN_PASSWORD_LENGTH } from '@lemmaboard/schema';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Button } from '../../shared/Button.tsx';
import { Message } from '../../shared/Message.tsx';
import { TextField } from '../../shared/TextField.tsx';
import styles from './AuthPage.module.css';
import { useChangePassword } from './useCurrentUser.ts';

export function ChangePasswordPage() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [mismatch, setMismatch] = useState(false);
  const change = useChangePassword();

  function submit(event: FormEvent) {
    event.preventDefault();
    if (newPassword !== repeat) {
      setMismatch(true);
      return;
    }
    setMismatch(false);
    change.mutate(
      { currentPassword, newPassword },
      {
        onSuccess: () => {
          setCurrentPassword('');
          setNewPassword('');
          setRepeat('');
        },
      },
    );
  }

  return (
    <div className={`${styles.card} ${styles.centred}`}>
      <h1>Change password</h1>
      <form className={styles.form} onSubmit={submit}>
        {mismatch && <Message kind="error">The two new passwords are not the same.</Message>}
        {change.error && <Message kind="error">{change.error.message}</Message>}
        {change.isSuccess && (
          <Message kind="success">
            Password changed. Other devices have been logged out.{' '}
            <Link to="/">Back to notebooks</Link>
          </Message>
        )}
        <TextField
          label="Current password"
          type="password"
          autoComplete="current-password"
          required
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
        />
        <TextField
          label="New password"
          type="password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          hint={`At least ${MIN_PASSWORD_LENGTH} characters. A few random words make a good password.`}
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
        />
        <TextField
          label="Repeat new password"
          type="password"
          autoComplete="new-password"
          required
          value={repeat}
          onChange={(event) => setRepeat(event.target.value)}
        />
        <Button type="submit" variant="primary" disabled={change.isPending}>
          {change.isPending ? 'Saving…' : 'Change password'}
        </Button>
      </form>
    </div>
  );
}
