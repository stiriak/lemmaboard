/**
 * The layout as the screens use it: the device's settings, with the notebook dropdown forced
 * on narrow screens.
 */
import { useMediaQuery } from '../../shared/useMediaQuery.ts';
import { effectiveSwitcher, NARROW_WIDTH_PX } from './layout-logic.ts';
import { useLayoutStore } from './layoutStore.ts';

export function useLayout() {
  const layout = useLayoutStore((state) => state.layout);
  const panelsHidden = useLayoutStore((state) => state.panelsHidden);
  const narrow = useMediaQuery(`(max-width: ${NARROW_WIDTH_PX}px)`);
  return { ...layout, notebookSwitcher: effectiveSwitcher(layout, narrow), narrow, panelsHidden };
}
