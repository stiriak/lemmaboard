import { BookOpen } from 'lucide-react';
import { useCurrentUser } from '../auth/useCurrentUser.ts';
import styles from './HomePage.module.css';

/** The bookshelf. Empty for now: notebooks arrive in Phase 2. */
export function HomePage() {
  const { data: user } = useCurrentUser();
  return (
    <section className={styles.empty}>
      <BookOpen className={styles.icon} size={48} aria-hidden />
      <h1>Welcome, {user?.displayName}</h1>
      <p>Your notebooks will appear here.</p>
    </section>
  );
}
