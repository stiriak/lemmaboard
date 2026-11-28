/**
 * A place in the top bar that a screen can fill, so the page title can sit on the same line as
 * the logo (owner's wish, 2026-11-28) instead of taking a line of its own.
 *
 * The top bar provides an empty element; a screen puts content into it with `<InTopBar>`. This
 * uses a React *portal*: the content is drawn inside the top bar, but still belongs to the screen
 * that rendered it (its state, its events), and disappears when that screen does.
 */
import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export const TopBarSlotContext = createContext<HTMLElement | null>(null);

export function InTopBar({ children }: { children: ReactNode }) {
  const slot = useContext(TopBarSlotContext);
  return slot ? createPortal(children, slot) : null;
}
