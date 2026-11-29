import { newId, type PageChange } from '@lemmaboard/schema';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client.ts';
import {
  RETRY_DELAYS_MS,
  SEND_DELAY_MS,
  createPageSaver,
  shownChanges,
  type SaverDeps,
} from './page-saver.ts';

const PAGE = 'page-1';
const remove = (): PageChange => ({ op: 'remove', id: newId() });

let sent: PageChange[][];
let answers: (() => Promise<{ revision: number }>)[];
let deps: SaverDeps & { savedCalls: number; busy: boolean };

beforeEach(() => {
  vi.useFakeTimers();
  sent = [];
  answers = [];
  deps = {
    savedCalls: 0,
    busy: false,
    send: (_pageId, changes) => {
      sent.push([...changes]);
      return (answers.shift() ?? (() => Promise.resolve({ revision: sent.length + 1 })))();
    },
    saved: () => void deps.savedCalls++,
    mayStart: () => !deps.busy,
  };
});
afterEach(() => {
  vi.useRealTimers();
});

const fail = (status: number) => () => Promise.reject(new ApiError(status, `error ${status}`));
const offline = () => Promise.reject(new ApiError(0, 'Lemmaboard cannot be reached.'));

describe('page saver', () => {
  it('keeps showing saved changes until the saved copy of the page has them', async () => {
    const saver = createPageSaver(deps);
    const first = remove();
    saver.add(PAGE, first);
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS);
    const later = remove();
    saver.add(PAGE, later);
    const state = saver.stateOf(PAGE);
    expect(state.sent).toEqual({ changes: [first], revision: 2 });
    // The copy is still at revision 1: show the saved change too, then the new one.
    expect(shownChanges(state, 1)).toEqual([first, later]);
    // The copy has caught up: only the unsaved one.
    expect(shownChanges(state, 2)).toEqual([later]);
  });

  it('sends quick changes together, a moment after the last one', async () => {
    const saver = createPageSaver(deps);
    saver.add(PAGE, remove());
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS - 100);
    saver.add(PAGE, remove());
    expect(sent).toHaveLength(0);
    expect(saver.stateOf(PAGE)).toMatchObject({ status: 'saving' });
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS);
    expect(sent).toEqual([[expect.anything(), expect.anything()]]);
    expect(saver.stateOf(PAGE)).toMatchObject({ unsaved: [], status: 'saved' });
    expect(deps.savedCalls).toBe(1);
    expect(saver.hasUnsaved()).toBe(false);
  });

  it('keeps changes made while a request is on its way, and sends them next', async () => {
    let finish!: (value: { revision: number }) => void;
    answers.push(() => new Promise((resolve) => (finish = resolve)));
    const saver = createPageSaver(deps);
    const first = remove();
    saver.add(PAGE, first);
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS);
    const second = remove();
    saver.add(PAGE, second);
    finish({ revision: 2 });
    await vi.advanceTimersByTimeAsync(0);
    expect(saver.stateOf(PAGE).unsaved).toEqual([second]);
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS);
    expect(sent).toEqual([[first], [second]]);
  });

  it('retries after a network error with growing pauses, keeping the changes', async () => {
    answers.push(offline, offline);
    const saver = createPageSaver(deps);
    saver.add(PAGE, remove());
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS);
    expect(saver.stateOf(PAGE).status).toBe('retrying');
    expect(saver.hasUnsaved()).toBe(true);
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0]!);
    expect(sent).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0]!);
    expect(sent).toHaveLength(2); // the second pause is longer
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[1]!);
    expect(sent).toHaveLength(3);
    expect(saver.stateOf(PAGE)).toMatchObject({ unsaved: [], status: 'saved' });
  });

  it('drops changes the server refuses for good, and says why', async () => {
    answers.push(fail(400));
    const saver = createPageSaver(deps);
    saver.add(PAGE, remove());
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS);
    expect(saver.stateOf(PAGE)).toEqual({ unsaved: [], status: 'saved', error: 'error 400' });
  });

  it('retries "page not found" a few times (the page may not be created yet)', async () => {
    answers.push(fail(404), fail(404));
    const saver = createPageSaver(deps);
    saver.add(PAGE, remove());
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS + RETRY_DELAYS_MS[0]! + RETRY_DELAYS_MS[1]!);
    expect(sent).toHaveLength(3);
    expect(saver.stateOf(PAGE)).toMatchObject({ status: 'saved', error: undefined });
  });

  it('waits while other changes are on their way', async () => {
    deps.busy = true;
    const saver = createPageSaver(deps);
    saver.add(PAGE, remove());
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS * 4);
    expect(sent).toHaveLength(0);
    deps.busy = false;
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS);
    expect(sent).toHaveLength(1);
  });

  it('sends many changes in several requests', async () => {
    const saver = createPageSaver(deps);
    for (let i = 0; i < 120; i++) saver.add(PAGE, remove());
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS + 10);
    expect(sent.map((batch) => batch.length)).toEqual([50, 50, 20]);
  });

  it('sends at once when asked to (leaving the page)', async () => {
    const saver = createPageSaver(deps);
    saver.add(PAGE, remove());
    saver.flush(PAGE);
    await vi.advanceTimersByTimeAsync(0);
    expect(sent).toHaveLength(1);
  });
});
