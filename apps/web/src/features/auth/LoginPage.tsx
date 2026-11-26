import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { Button } from '../../shared/Button.tsx';
import { Logo } from '../../shared/Logo.tsx';
import { Message } from '../../shared/Message.tsx';
import { TextField } from '../../shared/TextField.tsx';
import { ThemeSwitch } from '../../theme/ThemeSwitch.tsx';
import styles from './AuthPage.module.css';
import { useCurrentUser, useLogin } from './useCurrentUser.ts';

/** Only go back to addresses inside Lemmaboard, never to another website. */
function safeNext(next: string | null): string {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/';
}

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const login = useLogin();
  const { data: user } = useCurrentUser();
  const navigate = useNavigate();
  const next = safeNext(useSearchParams()[0].get('next'));

  if (user) return <Navigate to={next} replace />;

  function submit(event: FormEvent) {
    event.preventDefault(); // stop the browser's own form sending; we send it with fetch
    login.mutate({ email, password }, { onSuccess: () => navigate(next, { replace: true }) });
  }

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <div className={styles.logo}>
          <Logo variant="full" height={56} />
        </div>
        <form className={styles.form} onSubmit={submit}>
          <h1 className="visually-hidden">Log in to Lemmaboard</h1>
          {login.error && <Message kind="error">{login.error.message}</Message>}
          <TextField
            label="Email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <TextField
            label="Password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <Button type="submit" variant="primary" disabled={login.isPending}>
            {login.isPending ? 'Logging in…' : 'Log in'}
          </Button>
        </form>
      </div>
      <div className={styles.footer}>
        <ThemeSwitch />
      </div>
    </main>
  );
}
