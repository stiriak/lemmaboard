import styles from './Logo.module.css';

interface LogoProps {
  /** "full": icon + "Lemmaboard" (login screen). "mark": only the mark (toolbar). */
  variant: 'full' | 'mark';
  height: number;
}

/** The logo in its light or dark version, following the app's theme. */
export function Logo({ variant, height }: LogoProps) {
  const name = variant === 'full' ? 'logo' : 'mark';
  // The full logo contains the name as text, so its alt text matters; the mark sits
  // next to the written name, so screen readers can skip it.
  const alt = variant === 'full' ? 'Lemmaboard' : '';
  return (
    <>
      <img
        className={styles.light}
        src={`/brand/lemmaboard-${name}-light.svg`}
        alt={alt}
        height={height}
      />
      <img
        className={styles.dark}
        src={`/brand/lemmaboard-${name}-dark.svg`}
        alt={alt}
        height={height}
      />
    </>
  );
}
