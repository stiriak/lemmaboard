import { describe, expect, it } from 'vitest';
import { CONTACT_KEEP_MS, ContactLog, describeContact } from './contact-log.ts';
import type { PointerSample } from './input-router.ts';

function touch(fields: Partial<PointerSample>): PointerSample {
  return {
    id: 10,
    kind: 'touch',
    x: 0,
    y: 0,
    pressure: 0,
    button: 0,
    buttons: 1,
    width: 20,
    height: 22,
    ...fields,
  };
}

describe('contact log', () => {
  it('records a contact from down to up, with its biggest size and how far it moved', () => {
    const log = new ContactLog();
    log.down(touch({}), { accepted: false, use: 'ignored: pen is down' }, 1000);
    log.move(touch({ x: 3, y: 4, width: 45, height: 40 }));
    log.move(touch({ x: 1, y: 1, width: 30, height: 30 }));
    log.up(10, 1120, false);
    const [contact] = log.visible(1200);
    expect(contact).toMatchObject({ width: 45, height: 40, moved: 5, start: 1000, end: 1120 });
    expect(describeContact(contact!, 1200)).toBe(
      'touch 45×40 p 0.00 ✗ ignored: pen is down (moved 5 px, 120 ms)',
    );
  });

  it('shows lifted contacts for a while, then forgets them', () => {
    const log = new ContactLog();
    log.down(touch({}), { accepted: true, use: 'pan/zoom' }, 0);
    log.up(10, 100, true);
    expect(log.visible(100 + CONTACT_KEEP_MS - 1)).toHaveLength(1);
    expect(log.visible(100 + CONTACT_KEEP_MS)).toHaveLength(0);
    expect(describeContact(log.newest(1)[0]!, 0)).toContain('cancelled by the browser');
  });

  it('keeps a pointer ID that comes back as a new contact', () => {
    const log = new ContactLog();
    log.down(touch({}), { accepted: true, use: 'pan/zoom' }, 0);
    log.up(10, 50, false);
    log.down(touch({ x: 100 }), { accepted: true, use: 'pan/zoom' }, 60);
    log.move(touch({ x: 110 }));
    const [newest, older] = log.newest(2);
    expect(newest).toMatchObject({ x: 110, moved: 10, end: null });
    expect(older).toMatchObject({ x: 0, end: 50 });
  });

  it('notes the pressure range of a pen', () => {
    const log = new ContactLog();
    const pen = touch({ id: 1, kind: 'pen', pressure: 0.12, width: 1, height: 1 });
    log.down(pen, { accepted: true, use: 'draw' }, 0);
    log.move({ ...pen, pressure: 0.6 });
    expect(describeContact(log.newest(1)[0]!, 30)).toBe(
      'pen 1×1 p 0.12–0.60 ✓ draw (moved 0 px, 30 ms)',
    );
  });
});
