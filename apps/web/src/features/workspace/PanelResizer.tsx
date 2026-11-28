/**
 * The handle between the sections-and-pages panel and the page: drag it (mouse, pen or finger)
 * to make the panel wider or narrower. With the keyboard: focus it and use the arrow keys
 * (Home/End for narrowest/widest). Double-click (or double-tap) goes back to the usual width.
 */
import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import {
  DEFAULT_PANEL_WIDTH,
  MAX_PANEL_WIDTH,
  MIN_PANEL_WIDTH,
  usePanelWidths,
  type PanelKind,
} from './panelWidths.ts';
import styles from './PanelResizer.module.css';

const KEY_STEP = 16;

export function PanelResizer({ kind, side }: { kind: PanelKind; side: 'left' | 'right' }) {
  const width = usePanelWidths((state) => state.widths[kind]) ?? DEFAULT_PANEL_WIDTH[kind];
  const preview = usePanelWidths((state) => state.preview);
  const set = usePanelWidths((state) => state.set);
  const drag = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null);
  // With the panels on the right, moving the handle to the left makes the panel wider.
  const direction = side === 'left' ? 1 : -1;

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointerId: event.pointerId, startX: event.clientX, startWidth: width };
  }
  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (start?.pointerId !== event.pointerId) return;
    preview(kind, start.startWidth + (event.clientX - start.startX) * direction);
  }
  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointerId !== event.pointerId) return;
    drag.current = null;
    set(kind, usePanelWidths.getState().widths[kind] ?? width);
  }
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const changes: Record<string, number> = {
      ArrowLeft: width - KEY_STEP * direction,
      ArrowRight: width + KEY_STEP * direction,
      Home: MIN_PANEL_WIDTH,
      End: MAX_PANEL_WIDTH,
    };
    const next = changes[event.key];
    if (next === undefined) return;
    event.preventDefault();
    set(kind, next);
  }

  return (
    <div
      className={styles.resizer}
      role="separator"
      aria-orientation="vertical"
      aria-label="Panel width"
      aria-valuenow={width}
      aria-valuemin={MIN_PANEL_WIDTH}
      aria-valuemax={MAX_PANEL_WIDTH}
      tabIndex={0}
      title="Drag to change the panel’s width (double-click: usual width)"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
      onDoubleClick={() => set(kind, null)}
    />
  );
}
