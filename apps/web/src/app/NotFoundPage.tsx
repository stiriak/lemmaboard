import { Link } from 'react-router';
import screen from '../shared/Screen.module.css';

export function NotFoundPage() {
  return (
    <section className={screen.screen}>
      <h1>Page not found</h1>
      <p>
        This address does not exist in Lemmaboard. <Link to="/">Go to your notebooks</Link>
      </p>
    </section>
  );
}
