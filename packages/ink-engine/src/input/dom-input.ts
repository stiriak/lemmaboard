/**
 * Connects the browser's events to the engine: Pointer Events for pen, mouse and touch
 * (the only input API, as the spec asks), the wheel for scrolling and zooming, and Space for
 * panning with the mouse. Turns each event into a `PointerSample` for the `InputRouter`.
 */
import type { Point } from '../camera.ts';
import type { PointerKind, PointerSample } from './input-router.ts';

export interface DomInputHandlers {
  down(sample: PointerSample): void;
  move(samples: PointerSample[]): void;
  up(id: number): void;
  cancel(id: number): void;
  /** Ctrl+wheel (also a trackpad pinch): zoom by `factor` around a point. */
  wheelZoom(factor: number, around: Point): void;
  /** Wheel without Ctrl: scroll. */
  wheelPan(dx: number, dy: number): void;
  spaceChanged(held: boolean): void;
  /** Where a mouse or pen is over the area (also hovering, not pressed); null when it leaves. */
  hover(at: Point | null): void;
}

/** Starts listening; returns a function that stops listening again. */
export function listenToInput(element: HTMLElement, handlers: DomInputHandlers): () => void {
  const toSample = (event: PointerEvent): PointerSample => {
    const rect = element.getBoundingClientRect();
    return {
      id: event.pointerId,
      kind: pointerKind(event.pointerType),
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
      pressure: event.pressure,
      button: event.button,
      buttons: event.buttons,
      width: event.width || 1,
      height: event.height || 1,
    };
  };

  const onDown = (event: PointerEvent) => {
    // Keep receiving this pointer's events even when it leaves the drawing area.
    try {
      element.setPointerCapture(event.pointerId);
    } catch {
      // Not possible for some pointers (e.g. simulated ones in tests); drawing still works.
    }
    event.preventDefault();
    handlers.down(toSample(event));
  };

  const onMove = (event: PointerEvent) => {
    // Coalesced events: the browser may collect several pen positions per screen frame and
    // send only the last one. Asking for all of them makes fast curves smooth. Not every
    // browser has this (older iPad Safari), so fall back to the event itself.
    if (event.pointerType !== 'touch') {
      const rect = element.getBoundingClientRect();
      handlers.hover({ x: event.clientX - rect.left, y: event.clientY - rect.top });
    }
    const coalesced = event.getCoalescedEvents?.() ?? [];
    const events = coalesced.length > 0 ? coalesced : [event];
    const base = toSample(event);
    const rect = element.getBoundingClientRect();
    handlers.move(
      events.map((e) => ({
        ...base,
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        pressure: e.pressure,
        width: e.width || 1,
        height: e.height || 1,
      })),
    );
  };

  const onUp = (event: PointerEvent) => handlers.up(event.pointerId);
  const onCancel = (event: PointerEvent) => handlers.cancel(event.pointerId);
  const onLeave = (event: PointerEvent) => {
    if (event.pointerType !== 'touch') handlers.hover(null);
  };

  const onWheel = (event: WheelEvent) => {
    event.preventDefault(); // no page scrolling or browser zoom
    const rect = element.getBoundingClientRect();
    // Some mice report lines or pages instead of pixels.
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1;
    const dx = event.deltaX * unit;
    const dy = event.deltaY * unit;
    if (event.ctrlKey || event.metaKey) {
      handlers.wheelZoom(Math.exp(-dy * 0.01), {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      });
    } else if (event.shiftKey && dx === 0) {
      handlers.wheelPan(-dy, 0);
    } else {
      handlers.wheelPan(-dx, -dy);
    }
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.code !== 'Space' || isTypingTarget(event.target)) return;
    if (event.type === 'keydown') event.preventDefault(); // no page scrolling
    handlers.spaceChanged(event.type === 'keydown');
  };
  const onBlur = () => handlers.spaceChanged(false);

  // Long press on iPad would open a menu or the magnifier; right-click a context menu.
  const prevent = (event: Event) => event.preventDefault();
  // iPad Safari still shows its long-press menu ("Insert", "Search", ...) and the loupe when
  // only the pointer events are cancelled; cancelling the touch itself stops them. Pointer
  // events still arrive, and nothing inside the drawing area needs a tap.
  const preventTouch = (event: TouchEvent) => {
    if (event.cancelable) event.preventDefault();
  };

  element.addEventListener('pointerdown', onDown);
  element.addEventListener('pointermove', onMove);
  element.addEventListener('pointerup', onUp);
  element.addEventListener('pointercancel', onCancel);
  element.addEventListener('pointerleave', onLeave);
  element.addEventListener('wheel', onWheel, { passive: false });
  element.addEventListener('contextmenu', prevent);
  element.addEventListener('selectstart', prevent);
  element.addEventListener('touchstart', preventTouch, { passive: false });
  // Safari's own trackpad pinch events; Ctrl+wheel handles zooming instead.
  element.addEventListener('gesturestart', prevent);
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);
  window.addEventListener('blur', onBlur);

  return () => {
    element.removeEventListener('pointerdown', onDown);
    element.removeEventListener('pointermove', onMove);
    element.removeEventListener('pointerup', onUp);
    element.removeEventListener('pointercancel', onCancel);
    element.removeEventListener('pointerleave', onLeave);
    element.removeEventListener('wheel', onWheel);
    element.removeEventListener('contextmenu', prevent);
    element.removeEventListener('selectstart', prevent);
    element.removeEventListener('touchstart', preventTouch);
    element.removeEventListener('gesturestart', prevent);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKey);
    window.removeEventListener('blur', onBlur);
  };
}

function pointerKind(type: string): PointerKind {
  return type === 'pen' ? 'pen' : type === 'touch' ? 'touch' : 'mouse';
}

/** Space in a text field types a space; it must not start panning. */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target instanceof HTMLButtonElement
  );
}
