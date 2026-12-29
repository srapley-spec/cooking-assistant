import type { CookState } from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ApiClient } from '../api/client.ts';
import { Session } from '../session/session.ts';
import { CookConnection } from './cook-connection.ts';
import type { LiveSocket } from './live-socket.ts';

const COOK = 'example-cook';
const state = (now: string, over: Partial<CookState> = {}): CookState => ({
  v: 1,
  id: COOK,
  mode: 'home',
  degraded: false,
  finished: false,
  prepOnly: false,
  now,
  courses: [],
  shiftMinutes: 0,
  behindMinutes: 0,
  problems: [],
  unconfirmed: [],
  steps: [],
  probes: [],
  ovens: [],
  alerts: [],
  speaker: { on: true },
  changes: [],
  rules: {
    overdueAfterMinutes: 2,
    hotHolding: null,
    alerts: { title: 'Time to act', mergeWindowSeconds: 30 },
  },
  ...over,
});

const EARLY = '2027-01-03T14:00:00Z';
const LATE = '2027-01-03T14:01:00Z';

/** A Worker with one cook, whose answers and sockets the test controls. */
function invent(active: string | null = COOK) {
  const worker = { active, status: 200, online: true, tickets: 0 };
  const sockets: (LiveSocket & { path: string; close: ReturnType<typeof vi.fn<() => void>> })[] =
    [];
  const values = new Map([['device-token', 'example-token']]);
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
  const session = new Session(storage, {
    setSession: () => Promise.resolve({ ok: true, value: undefined }),
  });
  const answer = (path: string): Response => {
    if (worker.status !== 200) {
      const error = { code: 'unauthorised', message: 'No' };
      return Response.json({ v: 1, error }, { status: worker.status });
    }
    if (path.endsWith('/ticket')) return Response.json({ ticket: `t${++worker.tickets}` });
    return worker.active
      ? Response.json({ id: worker.active })
      : new Response(null, { status: 204 });
  };
  const fetch = vi.fn((path: string) =>
    worker.online ? Promise.resolve(answer(path)) : Promise.reject(new TypeError('no network')),
  );
  const connection = new CookConnection(new ApiClient(fetch, session), (path) => {
    const socket = { path, close: vi.fn<() => void>(), onmessage: null, onclose: null };
    sockets.push(socket);
    return socket;
  });
  const say = (cook: CookState) =>
    sockets.at(-1)?.onmessage?.({ data: JSON.stringify({ type: 'state', ...cook }) });
  return { connection, worker, sockets, session, say, fetch };
}

const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

test('it opens a socket with a ticket, never the token, and shows what it hears', async () => {
  const { connection, sockets, say } = invent();
  connection.start();
  await settle();
  expect(sockets[0]?.path).toBe(`/api/v1/cooks/${COOK}/live?ticket=t1`);
  say(state(EARLY));
  expect(connection.state.value).toMatchObject({ link: 'live', cook: { now: EARLY } });
});

test('an older state never replaces a newer one', async () => {
  const { connection, say } = invent();
  connection.start();
  await settle();
  say(state(LATE));
  say(state(EARLY));
  expect(connection.state.value.cook?.now).toBe(LATE);
});

test('silence for 30 seconds means lost: the steps stay, and it reconnects with a new ticket', async () => {
  const { connection, sockets, say } = invent();
  connection.start();
  await settle();
  say(state(EARLY));
  await vi.advanceTimersByTimeAsync(29_999);
  expect(connection.state.value.link).toBe('live');
  await vi.advanceTimersByTimeAsync(1);
  expect(connection.state.value).toMatchObject({ link: 'lost', cook: { now: EARLY } });
  expect(sockets[0]?.close).toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(500);
  expect(sockets[1]?.path).toContain('ticket=t2');
  say(state(LATE));
  expect(connection.state.value.link).toBe('live');
});

test('with no network it keeps trying, more slowly, and recovers', async () => {
  const { connection, worker, sockets, fetch } = invent();
  worker.online = false;
  connection.start();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(connection.state.value.link).toBe('lost');
  expect(fetch.mock.calls.length).toBeLessThan(12);
  worker.online = true;
  await vi.advanceTimersByTimeAsync(10_000);
  expect(sockets).toHaveLength(1);
});

test('with nothing cooking it says so, and notices when a cook starts', async () => {
  const { connection, worker, sockets } = invent(null);
  connection.start();
  await settle();
  expect(connection.state.value.link).toBe('idle');
  worker.active = COOK;
  await vi.advanceTimersByTimeAsync(15_000);
  expect(sockets).toHaveLength(1);
});

test('after a cook ends it goes back to waiting for the next', async () => {
  const { connection, worker, say } = invent();
  connection.start();
  await settle();
  say(state(LATE, { finished: true }));
  expect(connection.state.value.cook?.finished).toBe(true);
  worker.active = null;
  await vi.advanceTimersByTimeAsync(15_000);
  expect(connection.state.value).toMatchObject({ link: 'idle', cook: null });
});

test('a refused token signs the device out and stops trying', async () => {
  const { connection, worker, session, fetch } = invent();
  worker.status = 401;
  connection.start();
  await settle();
  expect(connection.state.value.link).toBe('signed-out');
  expect(session.token.value).toBeNull();
  const calls = fetch.mock.calls.length;
  await vi.advanceTimersByTimeAsync(60_000);
  expect(fetch.mock.calls).toHaveLength(calls);
});

test('a device revoked during a cook is signed out', async () => {
  const { connection, sockets, session } = invent();
  connection.start();
  await settle();
  sockets[0]?.onclose?.({ code: 4403 });
  expect(session.token.value).toBeNull();
  expect(connection.state.value).toMatchObject({ link: 'signed-out', cook: null });
});

test('a used ticket is replaced by a new one', async () => {
  const { connection, sockets } = invent();
  connection.start();
  await settle();
  sockets[0]?.onclose?.({ code: 4401 });
  await vi.advanceTimersByTimeAsync(500);
  expect(sockets[1]?.path).toContain('ticket=t2');
});

test('a device that wakes does not call what it holds live until it has heard again', async () => {
  const { connection, worker, say } = invent();
  connection.start();
  await settle();
  say(state(EARLY));
  worker.online = false;
  connection.start();
  expect(connection.state.value).toMatchObject({ link: 'connecting', cook: { now: EARLY } });
});

test('each message starts the wait for silence again', async () => {
  const { connection, say } = invent();
  connection.start();
  await settle();
  say(state(EARLY));
  await vi.advanceTimersByTimeAsync(20_000);
  say(state(LATE));
  await vi.advanceTimersByTimeAsync(20_000);
  expect(connection.state.value.link).toBe('live');
});

test('a state in a version it does not know is not shown', async () => {
  const { connection, say } = invent();
  connection.start();
  await settle();
  say({ ...state(EARLY), v: 2 as 1 });
  expect(connection.state.value.cook).toBeNull();
});

test('nothing happens after it is stopped, even for an answer already on its way', async () => {
  const { connection, sockets, fetch } = invent();
  connection.start();
  connection.stop();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(sockets).toHaveLength(0);
  expect(fetch).toHaveBeenCalledOnce();
});
