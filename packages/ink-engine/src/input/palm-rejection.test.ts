import { describe, expect, it } from 'vitest';
import type { PointerSample } from './input-router.ts';
import {
  PALM_DEFAULTS,
  PalmRejection,
  type GateEvent,
  type PalmSettings,
} from './palm-rejection.ts';

function sample(fields: Partial<PointerSample>): PointerSample {
  return {
    id: 1,
    kind: 'pen',
    x: 0,
    y: 0,
    pressure: 0.5,
    button: 0,
    buttons: 1,
    width: 1,
    height: 1,
    ...fields,
  };
}
const pen = (x = 0, y = 0) => sample({ id: 1, kind: 'pen', x, y });
/** A fingertip as the owner's iPad reports it: 63 × 63 px. */
const finger = (id: number, x = 500, y = 500, size = 63) =>
  sample({ id, kind: 'touch', x, y, pressure: 0, width: size, height: size });
const palm = (id: number, x = 500, y = 500) => finger(id, x, y, 200);

/** A gate with its own clock: `advance(ms)` moves the time on. */
function gate(settings: Partial<PalmSettings> = {}) {
  let time = 1000;
  const g = new PalmRejection(
    {
      ...PALM_DEFAULTS,
      penFirst: true,
      fingerDraws: false,
      handedness: 'right',
      ...settings,
    },
    () => time,
  );
  return {
    g,
    advance(ms: number) {
      time += ms;
    },
  };
}

const types = (events: GateEvent[]) => events.map((e) => e.type);

describe('palm rejection', () => {
  it('always passes pens and mice', () => {
    const { g } = gate();
    expect(types(g.down(pen()).forward)).toEqual(['down']);
    expect(types(g.move([pen(5, 5)]).forward)).toEqual(['move']);
    expect(types(g.up(1).forward)).toEqual(['up']);
    expect(types(g.down(sample({ id: 2, kind: 'mouse' })).forward)).toEqual(['down']);
  });

  describe('hand before pen (pen-first mode)', () => {
    it('a touch acts at once; the pen right after it takes it back', () => {
      const { g, advance } = gate();
      const touch = g.down(finger(10));
      expect(types(touch.forward)).toEqual(['down']);
      expect(touch.probation).toBe('start');
      expect(types(g.move([finger(10, 520, 450)]).forward)).toEqual(['move']);
      advance(60);
      const penDown = g.down(pen(100, 100));
      // The router cancels the touch first, then the pen comes down; the view goes back.
      expect(penDown.forward).toEqual([
        { type: 'cancel', id: 10 },
        { type: 'down', sample: pen(100, 100) },
      ]);
      expect(penDown.rejected).toEqual([{ id: 10, rule: 'hand before pen' }]);
      expect(penDown.probation).toBe('take back');
      // The hand stays ignored until it is lifted.
      expect(g.move([finger(10, 530, 520)]).forward).toEqual([]);
      expect(g.up(10).forward).toEqual([]);
    });

    it('the pen after the probation time takes nothing back', () => {
      const { g, advance } = gate();
      g.down(finger(10));
      advance(PALM_DEFAULTS.takeBackMs);
      const penDown = g.down(pen());
      expect(penDown.probation).toBeUndefined();
      // The router ignores the finger itself (it is down while the pen writes).
      expect(types(penDown.forward)).toEqual(['down']);
    });

    it('touches close together share one probation and are taken back together', () => {
      const { g, advance } = gate();
      expect(g.down(finger(10)).probation).toBe('start');
      advance(80);
      expect(g.down(finger(11, 560)).probation).toBeUndefined();
      advance(80); // the first one's time is over, but the second's is not
      const penDown = g.down(pen());
      expect(types(penDown.forward)).toEqual(['cancel', 'cancel', 'down']);
      expect(penDown.probation).toBe('take back');
    });

    it('a brush that was already lifted is taken back too', () => {
      const { g, advance } = gate();
      g.down(finger(10));
      g.move([finger(10, 500, 450)]);
      g.up(10);
      advance(50);
      const penDown = g.down(pen());
      expect(types(penDown.forward)).toEqual(['down']);
      expect(penDown.probation).toBe('take back');
    });

    it('is off without pen-first mode, and with "Draw with finger"', () => {
      for (const settings of [{ penFirst: false }, { fingerDraws: true }, { takeBackMs: 0 }]) {
        const { g } = gate(settings);
        expect(g.down(finger(10)).probation).toBeUndefined();
        expect(g.down(pen()).probation).toBeUndefined();
      }
    });
  });

  it('ignores touches that start while the pen is down', () => {
    const { g } = gate({ penFirst: false, writingHandZone: false });
    g.down(pen());
    expect(g.down(finger(10)).rejected).toEqual([{ id: 10, rule: 'pen is down' }]);
    g.up(1);
    // Still ignored after the pen lifted, until the finger is lifted itself.
    expect(g.move([finger(10, 600, 600)]).forward).toEqual([]);
    expect(g.up(10).forward).toEqual([]);
    expect(types(g.down(finger(10)).forward)).toEqual(['down']);
  });

  describe('contact size', () => {
    it('ignores palm-sized contacts, also in finger drawing mode and for gestures', () => {
      for (const settings of [{}, { penFirst: false }, { fingerDraws: true }]) {
        const { g } = gate(settings);
        const result = g.down(palm(10));
        expect(result.forward).toEqual([]);
        expect(result.rejected).toEqual([{ id: 10, rule: 'palm-sized' }]);
      }
    });

    it('a fingertip (63 px) is not a palm; the size is adjustable', () => {
      expect(gate({ penFirst: false }).g.down(finger(10)).rejected).toEqual([]);
      expect(gate({ penFirst: false, palmSizePx: 50 }).g.down(finger(10)).rejected).toHaveLength(1);
    });

    it('devices that report no size (1 × 1) are never palm-sized', () => {
      expect(gate({ penFirst: false }).g.down(finger(10, 0, 0, 1)).rejected).toEqual([]);
    });

    it('a touch that grows to palm size is dropped: the router is told to cancel it', () => {
      const { g } = gate({ penFirst: false });
      g.down(finger(10));
      const grown = g.move([palm(10, 510, 510)]);
      expect(grown.forward).toEqual([{ type: 'cancel', id: 10 }]);
      expect(grown.rejected).toEqual([{ id: 10, rule: 'palm-sized' }]);
      expect(g.up(10).forward).toEqual([]);
    });

    it('a resting palm plus a two-finger scroll: only the fingers pass', () => {
      const { g } = gate();
      const passed = [palm(10, 700, 700), finger(11, 300, 300), finger(12, 360, 300)]
        .map((touch) => g.down(touch).forward)
        .flat();
      expect(passed.map((e) => (e.type === 'down' ? e.sample.id : 0))).toEqual([11, 12]);
    });
  });

  describe('writing-hand zone', () => {
    it('right-handed: ignores touches right of and below the pen tip while writing', () => {
      const { g } = gate({ penFirst: false });
      g.down(pen(400, 300));
      g.up(1);
      expect(g.down(finger(10, 480, 380)).rejected).toEqual([{ id: 10, rule: 'writing hand' }]);
      // Left of the pen, or well above it: a deliberate finger.
      expect(g.down(finger(11, 200, 380)).rejected).toEqual([]);
      expect(g.down(finger(12, 480, 100)).rejected).toEqual([]);
    });

    it('left-handed: the zone is on the left', () => {
      const { g } = gate({ penFirst: false, handedness: 'left' });
      g.down(pen(400, 300));
      g.up(1);
      expect(g.down(finger(10, 300, 380)).rejected).toEqual([{ id: 10, rule: 'writing hand' }]);
      expect(g.down(finger(11, 600, 380)).rejected).toEqual([]);
    });

    it('follows the pen tip, and ends a moment after the pen lifts', () => {
      const { g, advance } = gate({ penFirst: false });
      g.down(pen(100, 100));
      g.move([pen(600, 300)]);
      g.up(1);
      expect(g.down(finger(10, 400, 400)).rejected).toEqual([]); // left of where the pen is now
      advance(PALM_DEFAULTS.handZoneMs + 1);
      expect(g.down(finger(11, 700, 400)).rejected).toEqual([]);
    });

    it('its time after the pen lifts is adjustable', () => {
      const { g, advance } = gate({ penFirst: false, handZoneMs: 2000 });
      g.down(pen(400, 300));
      g.up(1);
      advance(1500);
      expect(g.down(finger(10, 480, 380)).rejected).toEqual([{ id: 10, rule: 'writing hand' }]);
    });

    it('can be switched off', () => {
      const { g } = gate({ penFirst: false, writingHandZone: false });
      g.down(pen(400, 300));
      g.up(1);
      expect(g.down(finger(10, 480, 380)).rejected).toEqual([]);
    });
  });
});
