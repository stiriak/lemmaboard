import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InputPipeline } from './input-pipeline.ts';
import type { InputAction, PointerSample } from './input-router.ts';
import { PALM_DEFAULTS } from './palm-rejection.ts';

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

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function pipeline() {
  const actions: InputAction[] = [];
  const penUsed = vi.fn();
  const p = new InputPipeline(
    { actions: (a) => actions.push(...a), logChanged: () => {}, penUsed },
    () => performance.now(), // faked by vi.useFakeTimers
  );
  p.setDebugLog(true);
  p.setPalm({ penFirst: true, writingHandZone: false });
  return { p, actions, penUsed };
}

describe('input pipeline', () => {
  it('passes a held-back two-finger tap on after the hold-back time: undo', () => {
    const { p, actions } = pipeline();
    p.down(touch(10, 300, 300));
    p.down(touch(11, 360, 300));
    p.up(10);
    p.up(11);
    expect(actions).toEqual([]);
    expect(p.log!.newest(1)[0]!.decision.use).toBe('held back (waiting for the pen)');
    vi.advanceTimersByTime(PALM_DEFAULTS.holdBackMs);
    expect(actions).toEqual([{ kind: 'undo' }]);
    expect(p.log!.newest(1)[0]!.decision.use).toBe('pan/zoom (after waiting)');
  });

  it('drops the hand when the pen comes, and says why in the log', () => {
    const { p, actions, penUsed } = pipeline();
    p.down(touch(10, 300, 300));
    vi.advanceTimersByTime(50);
    p.down(pen);
    expect(penUsed).toHaveBeenCalledOnce();
    expect(actions.map((a) => a.kind)).toEqual(['stroke-start']);
    const hand = p.log!.newest(2)[1]!;
    expect(hand.decision).toEqual({ accepted: false, use: 'ignored: hand before pen' });
    vi.advanceTimersByTime(500);
    expect(actions.map((a) => a.kind)).toEqual(['stroke-start']);
  });
});
