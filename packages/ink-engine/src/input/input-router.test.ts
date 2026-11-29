import { describe, expect, it } from 'vitest';
import { InputRouter, type PointerSample } from './input-router.ts';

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
const pen = (fields: Partial<PointerSample> = {}) => sample({ id: 1, kind: 'pen', ...fields });
const mouse = (fields: Partial<PointerSample> = {}) => sample({ id: 2, kind: 'mouse', ...fields });
const finger = (id: number, x: number, y: number) =>
  sample({ id, kind: 'touch', x, y, pressure: 0 });

function router(fingerDraws = false) {
  return new InputRouter({ fingerDraws, spaceHeld: false });
}

describe('input router', () => {
  it('draws with the pen, passing on every coalesced point', () => {
    const r = router();
    expect(r.down(pen())).toEqual([{ kind: 'stroke-start', sample: pen(), eraser: false }]);
    const points = [pen({ x: 1 }), pen({ x: 2 })];
    expect(r.move(points)).toEqual([{ kind: 'stroke-move', samples: points }]);
    expect(r.up(1)).toEqual([{ kind: 'stroke-end' }]);
    expect(r.isDrawing).toBe(false);
  });

  it('erases with the eraser end of a pen', () => {
    const r = router();
    const eraserEnd = pen({ button: 5, buttons: 32 });
    expect(r.down(eraserEnd)).toEqual([{ kind: 'stroke-start', sample: eraserEnd, eraser: true }]);
    expect(r.move([pen({ buttons: 32, x: 3 })])[0]?.kind).toBe('stroke-move');
  });

  it('ignores touches while the pen is writing, until they are lifted', () => {
    const r = router();
    r.down(pen());
    expect(r.down(finger(10, 50, 50))).toEqual([]);
    expect(r.move([finger(10, 80, 80)])).toEqual([]);
    r.up(1);
    expect(r.move([finger(10, 90, 90)])).toEqual([]);
  });

  it('drops a finger stroke when the pen comes down', () => {
    const r = router(true);
    r.down(finger(10, 0, 0));
    expect(r.down(pen())).toEqual([
      { kind: 'stroke-cancel' },
      { kind: 'stroke-start', sample: pen(), eraser: false },
    ]);
  });

  it('draws with the left mouse button and pans with the right one', () => {
    const r = router();
    expect(r.down(mouse())[0]?.kind).toBe('stroke-start');
    r.up(2);
    expect(r.down(mouse({ button: 2, x: 10, y: 10 }))).toEqual([]);
    expect(r.move([mouse({ x: 15, y: 7 })])).toEqual([{ kind: 'pan', dx: 5, dy: -3 }]);
  });

  it('pans with Space + left mouse button', () => {
    const r = router();
    r.update({ spaceHeld: true });
    expect(r.down(mouse())).toEqual([]);
    expect(r.move([mouse({ x: 4 })])).toEqual([{ kind: 'pan', dx: 4, dy: 0 }]);
  });

  it('pans with one finger, once it moved deliberately', () => {
    const r = router();
    expect(r.down(finger(10, 0, 0))).toEqual([]);
    // A small wobble may be a tap or a resting hand: the page stays still.
    expect(r.move([finger(10, 3, 4)])).toEqual([]);
    // Then the page catches up with the finger at once, and follows it.
    expect(r.move([finger(10, 6, 8)])).toEqual([{ kind: 'pan', dx: 6, dy: 8 }]);
    expect(r.move([finger(10, 7, 8)])).toEqual([{ kind: 'pan', dx: 1, dy: 0 }]);
  });

  it('two fingers that hardly move do not scroll or zoom', () => {
    const r = router();
    r.down(finger(10, 0, 0));
    r.down(finger(11, 60, 0));
    expect(r.move([finger(10, 2, 3)])).toEqual([]);
    expect(r.move([finger(11, 62, 2)])).toEqual([]);
  });

  it('pinch-zooms with two fingers around their middle', () => {
    const r = router();
    r.down(finger(10, 0, 0));
    r.down(finger(11, 100, 0));
    expect(r.move([finger(11, 200, 0)])).toEqual([
      { kind: 'pinch', factor: 2, around: { x: 100, y: 0 }, dx: 50, dy: 0 },
    ]);
  });

  it('ignores a third finger', () => {
    const r = router();
    r.down(finger(10, 0, 0));
    r.down(finger(11, 100, 0));
    r.down(finger(12, 50, 50));
    expect(r.move([finger(12, 60, 60)])).toEqual([]);
  });

  describe('with "Draw with finger"', () => {
    it('draws with one finger', () => {
      const r = router(true);
      expect(r.down(finger(10, 0, 0))[0]?.kind).toBe('stroke-start');
      expect(r.move([finger(10, 5, 5)])[0]?.kind).toBe('stroke-move');
      expect(r.up(10)).toEqual([{ kind: 'stroke-end' }]);
    });

    it('drops the stroke when a second finger comes down, and zooms instead', () => {
      const r = router(true);
      r.down(finger(10, 0, 0));
      expect(r.down(finger(11, 100, 0))).toEqual([{ kind: 'stroke-cancel' }]);
      expect(r.move([finger(11, 50, 0)])[0]?.kind).toBe('pinch');
      expect(r.up(10)).toEqual([]);
    });
  });

  it('drops the stroke when the browser cancels the pointer', () => {
    const r = router();
    r.down(pen());
    expect(r.cancel(1)).toEqual([{ kind: 'stroke-cancel' }]);
  });
});

describe('finger taps', () => {
  /** A router with a clock the test moves forward. */
  function timed(fingerDraws = false) {
    const clock = { now: 0 };
    return { r: new InputRouter({ fingerDraws, spaceHeld: false }, () => clock.now), clock };
  }

  it('a quick two-finger tap undoes, a three-finger tap redoes', () => {
    const { r, clock } = timed();
    r.down(finger(10, 0, 0));
    r.down(finger(11, 100, 0));
    clock.now = 120;
    expect(r.up(10)).toEqual([]);
    expect(r.up(11)).toEqual([{ kind: 'undo' }]);

    r.down(finger(20, 0, 0));
    r.down(finger(21, 50, 0));
    r.down(finger(22, 100, 0));
    clock.now = 300;
    r.up(22);
    r.up(20);
    expect(r.up(21)).toEqual([{ kind: 'redo' }]);
  });

  it('allows a little wobble', () => {
    const { r } = timed();
    r.down(finger(10, 0, 0));
    r.down(finger(11, 100, 0));
    r.move([finger(11, 104, 3)]);
    r.up(10);
    expect(r.up(11)).toEqual([{ kind: 'undo' }]);
  });

  it('a pinch is not a tap', () => {
    const { r } = timed();
    r.down(finger(10, 0, 0));
    r.down(finger(11, 100, 0));
    r.move([finger(11, 140, 0)]);
    r.up(10);
    expect(r.up(11)).toEqual([]);
  });

  it('a long press is not a tap', () => {
    const { r, clock } = timed();
    r.down(finger(10, 0, 0));
    r.down(finger(11, 100, 0));
    clock.now = 800;
    r.up(10);
    expect(r.up(11)).toEqual([]);
  });

  it('one finger, or fingers while the pen writes, are no tap', () => {
    const { r } = timed();
    r.down(finger(10, 0, 0));
    expect(r.up(10)).toEqual([]);

    r.down(pen());
    r.down(finger(10, 0, 0));
    r.down(finger(11, 100, 0));
    r.up(10);
    expect(r.up(11)).toEqual([]);
    r.up(1);
  });

  it('the pen touching during a tap spoils it', () => {
    const { r } = timed();
    r.down(finger(10, 0, 0));
    r.down(finger(11, 100, 0));
    r.down(pen());
    r.up(1);
    r.up(10);
    expect(r.up(11)).toEqual([]);
  });

  it('a finger cancelled by the browser spoils it', () => {
    const { r } = timed();
    r.down(finger(10, 0, 0));
    r.down(finger(11, 100, 0));
    r.cancel(10);
    expect(r.up(11)).toEqual([]);
  });

  it('with "Draw with finger": drops the begun stroke and undoes', () => {
    const { r } = timed(true);
    expect(r.down(finger(10, 0, 0))[0]?.kind).toBe('stroke-start');
    expect(r.down(finger(11, 100, 0))).toEqual([{ kind: 'stroke-cancel' }]);
    r.up(10);
    expect(r.up(11)).toEqual([{ kind: 'undo' }]);
  });
});

describe('decisions for the debug overlay', () => {
  it('says what each new contact does, or why it is ignored', () => {
    const r = router();
    r.down(pen());
    expect(r.lastDecision).toEqual({ accepted: true, use: 'draw' });
    r.down(finger(10, 0, 0));
    expect(r.lastDecision).toEqual({ accepted: false, use: 'ignored: pen is down' });
    r.up(1);
    r.up(10);
    r.down(finger(11, 0, 0));
    expect(r.lastDecision).toEqual({ accepted: true, use: 'pan/zoom' });
    r.down(finger(12, 50, 0));
    r.down(finger(13, 90, 0));
    expect(r.lastDecision).toEqual({ accepted: false, use: 'ignored: third finger' });
  });
});
