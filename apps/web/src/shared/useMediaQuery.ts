import { useSyncExternalStore } from 'react';

/**
 * Whether a CSS media query matches, e.g. useMediaQuery('(max-width: 700px)'), updated when
 * the window changes. `useSyncExternalStore` is React's way to follow a value that lives
 * outside React (here: the browser's window size).
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () => matchMedia(query).matches,
  );
}
