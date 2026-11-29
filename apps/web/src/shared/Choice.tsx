/** A group of radio buttons with a heading, used in the settings dialogs. */
import { useId, type ReactNode } from 'react';
import styles from './Choice.module.css';

interface ChoiceProps<T extends string> {
  legend: string;
  value: T;
  onChange(value: T): void;
  /** [value, label, description] */
  options: [T, string, string][];
  note?: ReactNode;
}

/** A group of radio buttons. `<T extends string>`: works for any set of texts, e.g. 'left' | 'right'. */
export function Choice<T extends string>({
  legend,
  value,
  onChange,
  options,
  note,
}: ChoiceProps<T>) {
  const name = useId();
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{legend}</legend>
      {options.map(([option, label, description]) => (
        <label key={option} className={styles.option}>
          <input
            type="radio"
            name={name}
            checked={value === option}
            onChange={() => onChange(option)}
          />
          <span>
            {label}
            {description && <span className={styles.description}> – {description}</span>}
          </span>
        </label>
      ))}
      {note && <p className={styles.note}>{note}</p>}
    </fieldset>
  );
}
