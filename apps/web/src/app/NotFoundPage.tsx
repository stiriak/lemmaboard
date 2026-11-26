import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <section>
      <h1>Page not found</h1>
      <p>
        This address does not exist in Lemmaboard. <Link to="/">Go to your notebooks</Link>
      </p>
    </section>
  );
}
