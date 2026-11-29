import { describe, expect, it, vi } from 'vitest';
import { InputPipeline } from './input-pipeline.ts';
import type { InputAction, PointerSample } from './input-router.ts';

const touch = (id: number, x: number, y: number): PointerSample => ({
  id,
  kind: 'touch',
  x,
  y,
  pressure: 0,
  button: 0,
  buttons: 1,
  width: 40,
  height: 40,
});
const pen: PointerSample = { ...touch(1, 100, 100), kind: 'pen', pressure: 0.5 };

function pipeline() {
  const calls: string[] = [];
  const penUsed = vi.fn();
  const time = { now: 1000 };
  const p = new InputPipeline(
    {
      actions: (actions: InputAction[]) => actions.forEach((a) => calls.push(a.kind)),
      logChanged: () => {},
      penUsed,
      rememberView: () => calls.push('remember view'),
      restoreView: () => calls.push('restore view'),
    },
    () => time.now,
  );
  p.setDebugLog(true);
  p.setPalm({ penFirst: true, writingHandZone: false });
  return { p, calls, penUsed, time };
}

describe('input pipeline', () => {
  it('a finger scrolls at once; the pen right after it puts the view back first', () => {
    const { p, calls, penUsed, time } = pipeline();
    p.down(touch(10, 300, 300));
    p.move([touch(10, 300, 250)]);
    expect(calls).toEqual(['remember view', 'pan']);
    time.now += 50;
    p.down(pen);
    expect(penUsed).toHaveBeenCalledOnce();
    // The view goes back before the pen's first point is placed.
    expect(calls.slice(2)).toEqual(['restore view', 'stroke-start']);
    const hand = p.log!.newest(2)[1]!;
    expect(hand.decision).toEqual({
      accepted: false,
      use: 'ignored: hand before pen (taken back)',
    });
  });

  it('a two-finger tap undoes at once', () => {
    const { p, calls } = pipeline();
    p.down(touch(10, 300, 300));
    p.down(touch(11, 360, 300));
    p.up(10);
    p.up(11);
    expect(calls).toEqual(['remember view', 'undo']);
  });
});
