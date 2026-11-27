import { defaultLayout } from '@lemmaboard/schema';
import { describe, expect, it } from 'vitest';
import {
  changeLayout,
  effectiveSwitcher,
  parseDeviceLayout,
  shouldAdoptShared,
} from './layout-logic.ts';

const desktop = defaultLayout(true);

describe('defaults', () => {
  it('are rail, left side, right hand; tree with a mouse, tabs on touch only', () => {
    expect(desktop).toMatchObject({
      notebookSwitcher: 'rail',
      side: 'left',
      handedness: 'right',
      sectionStyle: 'tree',
    });
    expect(defaultLayout(false).sectionStyle).toBe('tabs');
  });
});

describe('shouldAdoptShared ("Use on all my devices")', () => {
  const shared = {
    layout: { ...desktop, side: 'right' as const },
    savedAt: '2026-11-27T10:00:00.000Z',
  };

  it('takes the shared layout on a device that never changed its own', () => {
    expect(shouldAdoptShared({ layout: desktop, changedAt: null }, shared)).toBe(true);
  });

  it('takes it when it is newer than the device’s last change', () => {
    expect(
      shouldAdoptShared({ layout: desktop, changedAt: '2026-11-27T09:59:59.000Z' }, shared),
    ).toBe(true);
  });

  it('keeps a change made on this device after the shared layout was saved', () => {
    expect(
      shouldAdoptShared({ layout: desktop, changedAt: '2026-11-27T10:00:01.000Z' }, shared),
    ).toBe(false);
  });

  it('does nothing when nothing was shared', () => {
    expect(shouldAdoptShared({ layout: desktop, changedAt: null }, undefined)).toBe(false);
  });
});

describe('effectiveSwitcher', () => {
  it('uses the dropdown on narrow screens, whatever the setting', () => {
    expect(effectiveSwitcher(desktop, true)).toBe('dropdown');
    expect(effectiveSwitcher(desktop, false)).toBe('rail');
  });
});

describe('changeLayout', () => {
  it('moves the panels away from the writing hand when the hand changes', () => {
    expect(changeLayout(desktop, { handedness: 'left' })).toMatchObject({
      handedness: 'left',
      side: 'right',
    });
    expect(
      changeLayout({ ...desktop, handedness: 'left', side: 'right' }, { handedness: 'right' }).side,
    ).toBe('left');
  });

  it('keeps a side chosen in the same change', () => {
    expect(changeLayout(desktop, { handedness: 'left', side: 'left' }).side).toBe('left');
  });

  it('leaves the side alone for other changes', () => {
    const custom = { ...desktop, side: 'right' as const };
    expect(changeLayout(custom, { sectionStyle: 'tabs' }).side).toBe('right');
  });
});

describe('parseDeviceLayout', () => {
  it('falls back to the defaults for missing or broken data', () => {
    for (const stored of [null, '', 'not json', '{"layout":{"side":"top"}}', '[]']) {
      expect(parseDeviceLayout(stored, true)).toEqual({ layout: desktop, changedAt: null });
    }
  });

  it('reads a stored layout and fills in settings it does not have yet', () => {
    const stored = JSON.stringify({
      layout: { side: 'right' },
      changedAt: '2026-11-27T10:00:00.000Z',
    });
    expect(parseDeviceLayout(stored, true)).toEqual({
      layout: { ...desktop, side: 'right' },
      changedAt: '2026-11-27T10:00:00.000Z',
    });
  });
});
