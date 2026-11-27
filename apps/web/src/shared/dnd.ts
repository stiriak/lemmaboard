/**
 * Drag and drop (dnd-kit), set up the same way everywhere:
 *  - mouse and pen: press and move a few pixels (a click stays a click);
 *  - finger: hold still for a moment, then move (a quick swipe still scrolls; holding
 *    without moving opens the long-press menu instead);
 *  - keyboard: Space picks up the focused item, arrow keys move it, Space drops it,
 *    Escape cancels. (Enter keeps its usual job of opening the item.)
 */
import {
  KeyboardCode,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useEffect, type CSSProperties } from 'react';

/**
 * When a drag ends, the item is under the pointer, so the browser also "clicks" it. dnd-kit
 * stops that click from reaching the app, but not the browser's own action: on a link, the
 * browser would follow it (a full page reload). This listener on the whole window runs before
 * dnd-kit's (it is added first) and cancels the browser's action for that one click.
 */
let suppressNextClick = false;
if (typeof window !== 'undefined') {
  window.addEventListener(
    'click',
    (event) => {
      if (!suppressNextClick) return;
      suppressNextClick = false;
      event.preventDefault();
    },
    true,
  );
}

export function useDragSensors() {
  return useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: {
        start: [KeyboardCode.Space],
        cancel: [KeyboardCode.Esc],
        end: [KeyboardCode.Space],
      },
    }),
  );
}

/**
 * Makes one element draggable inside a sortable list. Spread `props` onto it and merge
 * `style` into its own style. The element keeps its own role (a link stays a link).
 *
 * To move a bigger element but grab only a part of it, put `nodeRef` and `style` on the
 * whole element and `handleProps` on the part.
 */
export function useSortableItem(id: string, label: string) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  });
  // dnd-kit would make the element a "button"; we keep links as links.
  // (`role: undefined` leaves the attribute out, so the element's own role counts.)
  const keepRole = { ...attributes, role: undefined };
  const style: CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
    // The dragged item stays above its neighbours and looks lifted.
    zIndex: isDragging ? 10 : undefined,
    opacity: isDragging ? 0.85 : undefined,
    position: isDragging ? 'relative' : undefined,
  };
  // While this item is dragged, the click that follows the drop is cancelled (see below).
  useEffect(() => {
    if (isDragging) {
      suppressNextClick = true;
      return;
    }
    // Cleared shortly after, so the next real click works even if the browser sent no click.
    const timer = setTimeout(() => (suppressNextClick = false), 100);
    return () => clearTimeout(timer);
  }, [isDragging]);

  const handleProps = {
    // Browsers can drag links themselves (and open them when dropped); only our drag is wanted.
    draggable: false,
    ...keepRole,
    ...listeners,
    'aria-roledescription': 'draggable',
    'data-drag-label': label,
  };
  return {
    isDragging,
    style,
    nodeRef: setNodeRef,
    handleProps,
    props: { ref: setNodeRef, ...handleProps },
  };
}

/** What screen readers hear while dragging, using the item names instead of IDs. */
export function announcements(nameOf: (id: string) => string): Announcements {
  return {
    onDragStart: ({ active }) => `Picked up ${nameOf(String(active.id))}.`,
    onDragOver: ({ active, over }) => {
      const name = nameOf(String(active.id));
      if (!over) return `${name} is not over a place.`;
      if (over.id === active.id) return `${name} is at its current place.`;
      return `${name} is over ${nameOf(String(over.id))}.`;
    },
    onDragEnd: ({ active, over }) =>
      over
        ? `Dropped ${nameOf(String(active.id))} at ${nameOf(String(over.id))}.`
        : `Dropped ${nameOf(String(active.id))}.`,
    onDragCancel: ({ active }) => `Moving ${nameOf(String(active.id))} was cancelled.`,
  };
}
