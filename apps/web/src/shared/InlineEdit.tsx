/**
 * A name that turns into a text field where it is shown (no dialog).
 * Enter or clicking elsewhere saves, Escape cancels. An empty name is not saved.
 *
 *   {renaming
 *     ? <InlineEdit value={name} label="Section name" onDone={(name) => ...} />
 *     : <span>{name}</span>}
 */
import { useEffect, useRef, useState } from 'react';
import styles from './InlineEdit.module.css';

interface InlineEditProps {
  value: string;
  /** For screen readers, e.g. "Section name". */
  label: string;
  /** Called once when editing ends: the new text, or null if cancelled or unchanged. */
  onDone(value: string | null): void;
  maxLength?: number;
  /** An empty text is allowed (page titles); otherwise it counts as cancelled. */
  allowEmpty?: boolean;
  className?: string;
}

export function InlineEdit({
  value,
  label,
  onDone,
  maxLength = 200,
  allowEmpty,
  className,
}: InlineEditProps) {
  const [text, setText] = useState(value);
  const input = useRef<HTMLInputElement>(null);
  // Enter, Escape and the blur that follows must only end editing once.
  const finished = useRef(false);

  useEffect(() => {
    // Wait a moment, so a menu that just closed cannot take the focus back.
    const timer = setTimeout(() => {
      input.current?.focus();
      input.current?.select();
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  function finish(save: boolean) {
    if (finished.current) return;
    finished.current = true;
    const trimmed = text.trim();
    const changed = trimmed !== value && (allowEmpty || trimmed !== '');
    onDone(save && changed ? trimmed : null);
  }

  return (
    <input
      ref={input}
      className={`${styles.input} ${className ?? ''}`}
      aria-label={label}
      value={text}
      maxLength={maxLength}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={(event) => {
        // Keys typed here must not reach the sidebar or the page behind it.
        event.stopPropagation();
        if (event.key === 'Enter') finish(true);
        if (event.key === 'Escape') finish(false);
      }}
      // A click in the field must not open the page or fold the section it sits in.
      onClick={(event) => event.stopPropagation()}
    />
  );
}
