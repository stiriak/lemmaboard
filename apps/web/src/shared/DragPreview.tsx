/**
 * The floating copy of a dragged item. It follows the pointer (pen, finger, mouse) above
 * everything else on the screen, so it is never cut off by a scrolling panel or hidden behind
 * the page. The original stays in its list, faded, as a placeholder.
 *
 *   const preview = useDragPreview();
 *   <DndContext onDragStart={preview.onDragStart} onDragEnd={(e) => { preview.clear(); ... }}
 *               onDragCancel={preview.clear}>
 *     ...
 *     <DragPreview label={preview.active ? nameOf(preview.active) : null} />
 */
import { DragOverlay, type DragStartEvent } from '@dnd-kit/core';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './DragPreview.module.css';

export function useDragPreview() {
  const [active, setActive] = useState<string | null>(null);
  return {
    /** The ID of the item being dragged, or null. */
    active,
    onDragStart: (event: DragStartEvent) => setActive(String(event.active.id)),
    clear: () => setActive(null),
  };
}

export function DragPreview({ label }: { label: string | null }) {
  // A "portal" draws it at the end of the page (outside every panel), so nothing can clip it.
  return createPortal(
    <DragOverlay dropAnimation={null} zIndex={1000}>
      {label !== null && (
        <div className={styles.preview} data-drag-preview aria-hidden>
          {label}
        </div>
      )}
    </DragOverlay>,
    document.body,
  );
}
