import { describe, expect, it } from 'vitest';
import type { PointerSample } from './input-router.ts';
import {
  HAND_ZONE_LINGER_MS,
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
    it('drops a touch completely when the pen comes down while it is held back', () => {
      const { g, advance } = gate();
      const held = g.down(finger(10));
      expect(held.forward).toEqual([]);
      expect(held.held).toBe(10);
      g.move([finger(10, 520, 510)]);
      advance(60);
      const penDown = g.down(pen(100, 100));
      expect(types(penDown.forward)).toEqual(['down']);
      expect(penDown.rejected).toEqual([{ id: 10, rule: 'hand before pen' }]);
      expect(g.nextReleaseAt()).toBeNull();
      // The hand stays ignored until it is lifted.
      expect(g.move([finger(10, 530, 520)]).forward).toEqual([]);
      expect(g.up(10).forward).toEqual([]);
    });

    it('passes on a held-back finger in order when no pen comes', () => {
      const { g, advance } = gate();
      g.down(finger(10));
      g.move([finger(10, 500, 450)]);
      expect(g.nextReleaseAt()).toBe(1000 + PALM_DEFAULTS.holdBackMs);
      advance(50);
      expect(g.release().forward).toEqual([]); // not yet
      advance(PALM_DEFAULTS.holdBackMs);
      expect(types(g.release().forward)).toEqual(['down', 'move']);
      // From now on its events pass straight through.
      expect(types(g.move([finger(10, 500, 400)]).forward)).toEqual(['move']);
      expect(types(g.up(10).forward)).toEqual(['up']);
    });

    it('keeps the fingers of a quick two-finger tap together and in order', () => {
      const { g, advance } = gate();
      g.down(finger(10));
      advance(30);
      g.down(finger(11, 560));
      advance(40);
      g.up(10);
      g.up(11);
      // Released when the last finger's time is up, all at once.
      expect(g.nextReleaseAt()).toBe(1030 + PALM_DEFAULTS.holdBackMs);
      advance(100);
      expect(types(g.release().forward)).toEqual(['down', 'down', 'up', 'up']);
    });

    it('a finger that was lifted while held back is dropped too when the pen comes', () => {
      const { g, advance } = gate();
      g.down(finger(10));
      g.up(10);
      advance(50);
      const penDown = g.down(pen());
      expect(types(penDown.forward)).toEqual(['down']);
      advance(500);
      expect(g.release().forward).toEqual([]);
    });

    it('a held-back touch whose time is up is passed on before the next event', () => {
      const { g, advance } = gate();
      g.down(finger(10));
      advance(200); // the timer was late
      expect(types(g.down(pen()).forward)).toEqual(['down', 'down']);
    });

    it('is off without pen-first mode, and with "Draw with finger"', () => {
      expect(types(gate({ penFirst: false }).g.down(finger(10)).forward)).toEqual(['down']);
      expect(types(gate({ fingerDraws: true }).g.down(finger(10)).forward)).toEqual(['down']);
      expect(types(gate({ holdBackMs: 0 }).g.down(finger(10)).forward)).toEqual(['down']);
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

    it('a held-back touch that grows to palm size is never passed on', () => {
      const { g, advance } = gate();
      g.down(finger(10));
      g.down(finger(11, 600));
      g.move([palm(10)]);
      advance(200);
      const released = g.release().forward;
      expect(released).toEqual([{ type: 'down', sample: finger(11, 600) }]);
    });

    it('a resting palm plus a two-finger scroll: only the fingers pass', () => {
      const { g, advance } = gate();
      g.down(palm(10, 700, 700));
      g.down(finger(11, 300, 300));
      g.down(finger(12, 360, 300));
      advance(200);
      const downs = g.release().forward.filter((e) => e.type === 'down');
      expect(downs.map((e) => (e.type === 'down' ? e.sample.id : 0))).toEqual([11, 12]);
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
      advance(HAND_ZONE_LINGER_MS + 1);
      expect(g.down(finger(11, 700, 400)).rejected).toEqual([]);
    });

    it('can be switched off', () => {
      const { g } = gate({ penFirst: false, writingHandZone: false });
      g.down(pen(400, 300));
      g.up(1);
      expect(g.down(finger(10, 480, 380)).rejected).toEqual([]);
    });
  });
});
