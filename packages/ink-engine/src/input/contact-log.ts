/**
 * The contact log for the debug overlay (spec, feature 1): every pen, finger and mouse contact
 * from down to up, with what the device reported (kind, size, pressure) and what the engine
 * decided (accepted for drawing, scrolling, ... or ignored, and why). Shown on the tablet itself,
 * so palm rejection problems can be seen and its thresholds calibrated on real devices.
 *
 * Positions and sizes are in CSS px inside the drawing area. Pure logic, no DOM.
 */
import type { ContactDecision, PointerKind, PointerSample } from './input-router.ts';

/** A lifted contact stays visible this long (ms), fading. */
export const CONTACT_KEEP_MS = 2500;
/** At most this many contacts are remembered (the list shows the newest). */
const MAX_CONTACTS = 40;

export interface Contact {
  id: number;
  kind: PointerKind;
  /** Where it is now (or was lifted). */
  x: number;
  y: number;
  /** The biggest size reported while it was down (a palm grows as it settles). */
  width: number;
  height: number;
  /** Pressure at the start and the highest seen (pens; fingers usually report 0 or 0.5). */
  pressure: number;
  maxPressure: number;
  decision: ContactDecision;
  /** How far it moved from where it came down (px). */
  moved: number;
  start: number;
  end: number | null;
  /** Lifted normally, or taken away by the browser (e.g. a system gesture). */
  cancelled: boolean;
}

export class ContactLog {
  private contacts: Contact[] = [];
  private readonly starts = new Map<number, { x: number; y: number }>();

  down(sample: PointerSample, decision: ContactDecision, now: number): void {
    this.starts.set(sample.id, { x: sample.x, y: sample.y });
    this.contacts.push({
      id: sample.id,
      kind: sample.kind,
      x: sample.x,
      y: sample.y,
      width: sample.width,
      height: sample.height,
      pressure: sample.pressure,
      maxPressure: sample.pressure,
      decision,
      moved: 0,
      start: now,
      end: null,
      cancelled: false,
    });
    if (this.contacts.length > MAX_CONTACTS) this.contacts.shift();
  }

  move(sample: PointerSample): void {
    const contact = this.active(sample.id);
    const start = this.starts.get(sample.id);
    if (!contact || !start) return;
    contact.x = sample.x;
    contact.y = sample.y;
    contact.width = Math.max(contact.width, sample.width);
    contact.height = Math.max(contact.height, sample.height);
    contact.maxPressure = Math.max(contact.maxPressure, sample.pressure);
    contact.moved = Math.max(contact.moved, Math.hypot(sample.x - start.x, sample.y - start.y));
  }

  /** A later decision about a contact (palm rejection held it back, then passed or dropped it). */
  decide(id: number, decision: ContactDecision): void {
    const contact = this.contacts.findLast((c) => c.id === id);
    if (contact) contact.decision = decision;
  }

  up(id: number, now: number, cancelled: boolean): void {
    const contact = this.active(id);
    this.starts.delete(id);
    if (!contact) return;
    contact.end = now;
    contact.cancelled = cancelled;
  }

  /** Contacts still down, or lifted less than `CONTACT_KEEP_MS` ago. */
  visible(now: number): readonly Contact[] {
    return this.contacts.filter((c) => c.end === null || now - c.end < CONTACT_KEEP_MS);
  }

  /** The newest contacts, newest first (for the list in the corner). */
  newest(count: number): readonly Contact[] {
    return this.contacts.slice(-count).reverse();
  }

  private active(id: number): Contact | undefined {
    for (let i = this.contacts.length - 1; i >= 0; i--) {
      const contact = this.contacts[i]!;
      if (contact.id === id && contact.end === null) return contact;
    }
    return undefined;
  }
}

/** One line of text about a contact, as the overlay shows it. */
export function describeContact(contact: Contact, now: number): string {
  const size = `${round(contact.width)}×${round(contact.height)}`;
  const pressure =
    contact.maxPressure === contact.pressure
      ? `p ${contact.pressure.toFixed(2)}`
      : `p ${contact.pressure.toFixed(2)}–${contact.maxPressure.toFixed(2)}`;
  const time = `${Math.round((contact.end ?? now) - contact.start)} ms`;
  const mark = contact.decision.accepted ? '✓' : '✗';
  const ending = contact.cancelled ? ', cancelled by the browser' : '';
  return `${contact.kind} ${size} ${pressure} ${mark} ${contact.decision.use} (moved ${round(contact.moved)} px, ${time}${ending})`;
}

const round = (value: number) => Math.round(value * 10) / 10;
