import { Monitor, Moon, Sun } from 'lucide-react';
import { setThemeChoice, useThemeChoice, type ThemeChoice } from './theme.ts';
import styles from './ThemeSwitch.module.css';

const OPTIONS: { choice: ThemeChoice; label: string; Icon: typeof Sun }[] = [
  { choice: 'system', label: 'System', Icon: Monitor },
  { choice: 'light', label: 'Light', Icon: Sun },
  { choice: 'dark', label: 'Dark', Icon: Moon },
];

/** System / Light / Dark, as three buttons that work like radio buttons. */
export function ThemeSwitch() {
  const current = useThemeChoice();
  return (
    <div className={styles.group} role="radiogroup" aria-label="Colour theme">
      {OPTIONS.map(({ choice, label, Icon }) => (
        <button
          key={choice}
          type="button"
          role="radio"
          aria-checked={current === choice}
          className={styles.option}
          onClick={() => setThemeChoice(choice)}
          title={label}
        >
          <Icon size={18} aria-hidden />
          <span className={styles.label}>{label}</span>
        </button>
      ))}
    </div>
  );
}
