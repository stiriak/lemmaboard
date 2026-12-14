// An IndexedDB in memory, so the device outbox can be tested without a browser.
import 'fake-indexeddb/auto';
import { newId, type PageChange } from '@lemmaboard/schema';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client.ts';
import { createDeviceDatabase, type DeviceDatabase } from '../../local/database.ts';
import { openOutbox } from '../../local/outbox.ts';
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
  // Only the timers: the in-memory IndexedDB needs the real setImmediate to answer.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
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
    saver.add(PAGE, [first]);
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS);
    const later = remove();
    saver.add(PAGE, [later]);
    const state = saver.stateOf(PAGE);
    expect(state.sent).toEqual({ changes: [first], revision: 2 });
    // The copy is still at revision 1: show the saved change too, then the new one.
    expect(shownChanges(state, 1)).toEqual([first, later]);
    // The copy has caught up: only the unsaved one.
    expect(shownChanges(state, 2)).toEqual([later]);
  });

  it('sends quick changes together, a moment after the last one', async () => {
    const saver = createPageSaver(deps);
    saver.add(PAGE, [remove()]);
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS - 100);
    saver.add(PAGE, [remove()]);
    expect(sent).toHaveLength(0);
    expect(saver.stateOf(PAGE)).toMatchObject({ status: 'saving' });
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS);
    expect(sent).toEqual([[expect.anything(), expect.anything()]]);
    expect(saver.stateOf(PAGE)).toMatchObject({ unsaved: [], status: 'saved' });
    expect(deps.savedCalls).toBe(1);
    expect(saver.waitingCount()).toBe(0);
  });

  it('keeps changes made while a request is on its way, and sends them next', async () => {
    let finish!: (value: { revision: number }) => void;
    answers.push(() => new Promise((resolve) => (finish = resolve)));
    const saver = createPageSaver(deps);
    const first = remove();
    saver.add(PAGE, [first]);
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS);
    const second = remove();
    saver.add(PAGE, [second]);
    finish({ revision: 2 });
    await vi.advanceTimersByTimeAsync(0);
    expect(saver.stateOf(PAGE).unsaved).toEqual([second]);
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS);
    expect(sent).toEqual([[first], [second]]);
  });

  it('retries after a network error with growing pauses, keeping the changes', async () => {
    answers.push(offline, offline);
    const saver = createPageSaver(deps);
    saver.add(PAGE, [remove()]);
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS);
    expect(saver.stateOf(PAGE).status).toBe('offline');
    expect(saver.waitingCount()).toBe(1);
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
    saver.add(PAGE, [remove()]);
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS);
    expect(saver.stateOf(PAGE)).toEqual({ unsaved: [], status: 'saved', error: 'error 400' });
  });

  it('retries "page not found" a few times (the page may not be created yet)', async () => {
    answers.push(fail(404), fail(404));
    const saver = createPageSaver(deps);
    saver.add(PAGE, [remove()]);
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS + RETRY_DELAYS_MS[0]! + RETRY_DELAYS_MS[1]!);
    expect(sent).toHaveLength(3);
    expect(saver.stateOf(PAGE)).toMatchObject({ status: 'saved', error: undefined });
  });

  it('waits while other changes are on their way', async () => {
    deps.busy = true;
    const saver = createPageSaver(deps);
    saver.add(PAGE, [remove()]);
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS * 4);
    expect(sent).toHaveLength(0);
    deps.busy = false;
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS);
    expect(sent).toHaveLength(1);
  });

  it('sends many changes in several requests', async () => {
    const saver = createPageSaver(deps);
    for (let i = 0; i < 120; i++) saver.add(PAGE, [remove()]);
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS + 10);
    expect(sent.map((batch) => batch.length)).toEqual([50, 50, 20]);
  });

  it('sends at once when asked to (leaving the page)', async () => {
    const saver = createPageSaver(deps);
    saver.add(PAGE, [remove()]);
    saver.flush(PAGE);
    await vi.advanceTimersByTimeAsync(0);
    expect(sent).toHaveLength(1);
  });
});

describe('page saver with the outbox on the device', () => {
  let db: DeviceDatabase;
  beforeEach(async () => {
    db = createDeviceDatabase(`test-${newId()}`);
    await db.open();
  });
  afterEach(async () => {
    await db.delete();
  });

  async function rows() {
    return (await db.outbox.orderBy('seq').toArray()).map((row) => row.change);
  }

  it('writes changes to the device first and removes them once the server has them', async () => {
    const saver = createPageSaver(deps);
    const outbox = await openOutbox(db);
    await saver.start(outbox);
    const change = remove();
    saver.add(PAGE, [change]);
    await outbox.settled();
    expect(await rows()).toEqual([change]);
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS);
    await outbox.settled();
    expect(await rows()).toEqual([]);
  });

  it('sends what was written offline after a reload, in order, and only once', async () => {
    answers.push(offline, offline);
    const before = createPageSaver(deps);
    const outbox = await openOutbox(db);
    await before.start(outbox);
    const [a, b, c] = [remove(), remove(), remove()];
    before.add(PAGE, [a, b]);
    before.add('page-2', [c]);
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS);
    expect(before.stateOf(PAGE).status).toBe('offline');
    await outbox.settled();
    before.stop(); // the tab is closed

    // Reopened: a new saver on the same device database.
    sent = [];
    const after = createPageSaver(deps);
    await after.start(await openOutbox(db));
    expect(after.stateOf(PAGE).unsaved).toEqual([a, b]);
    await vi.advanceTimersByTimeAsync(0);
    expect(sent).toEqual(expect.arrayContaining([[a, b], [c]]));
    expect(sent).toHaveLength(2);
    expect(after.waitingCount()).toBe(0);
  });

  it('numbers new changes after the ones still waiting from before', async () => {
    const first = await openOutbox(db);
    const [a, b] = [remove(), remove()];
    first.add(PAGE, [a]);
    await first.settled();
    const second = await openOutbox(db);
    second.add(PAGE, [b]);
    await second.settled();
    expect(await rows()).toEqual([a, b]);
  });

  it('drops refused changes from the device too', async () => {
    answers.push(fail(400));
    const saver = createPageSaver(deps);
    const outbox = await openOutbox(db);
    await saver.start(outbox);
    saver.add(PAGE, [remove()]);
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS);
    await outbox.settled();
    expect(await rows()).toEqual([]);
  });

  it('keeps changes when the server says "not logged in"', async () => {
    answers.push(fail(401));
    const saver = createPageSaver(deps);
    await saver.start(await openOutbox(db));
    saver.add(PAGE, [remove()]);
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS);
    expect(saver.stateOf(PAGE).status).toBe('retrying');
    expect(saver.waitingCount()).toBe(1);
  });

  it('tries again at once when the connection is back', async () => {
    answers.push(offline);
    const saver = createPageSaver(deps);
    await saver.start(await openOutbox(db));
    saver.add(PAGE, [remove()]);
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS);
    expect(sent).toHaveLength(1);
    saver.retryNow();
    await vi.advanceTimersByTimeAsync(0);
    expect(sent).toHaveLength(2);
    expect(saver.stateOf(PAGE).status).toBe('saved');
  });

  it('says when closing the tab could lose changes', async () => {
    const saver = createPageSaver(deps);
    saver.add(PAGE, [remove()]); // before start: memory only
    expect(saver.isDurable()).toBe(false);
    expect(saver.hasUnwritten()).toBe(true);
    const outbox = await openOutbox(db);
    await saver.start(outbox);
    saver.add(PAGE, [remove()]);
    expect(saver.hasUnwritten()).toBe(true); // being written
    await outbox.settled();
    expect(saver.hasUnwritten()).toBe(false); // on the device, though not sent yet
    expect(saver.waitingCount()).toBe(1);
  });

  it('stops sending after logging out', async () => {
    const saver = createPageSaver(deps);
    await saver.start(await openOutbox(db));
    saver.add(PAGE, [remove()]);
    saver.stop();
    await vi.advanceTimersByTimeAsync(SEND_DELAY_MS * 2);
    expect(sent).toHaveLength(0);
    expect(saver.waitingCount()).toBe(0);
  });
});
