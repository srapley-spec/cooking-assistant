import type { CookState } from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import live from '../config/live.json';
import { call, fakeOutside, freshStore, signIn, startCook, type Client } from '../test/app.ts';
import { passSeconds, startClock } from '../test/clock.ts';

let client: Client;
beforeEach(async () => {
  fakeOutside();
  startClock();
  await freshStore();
  client = await startCook();
});
afterEach(() => vi.useRealTimers());

interface Page {
  socket: WebSocket;
  states: (CookState & { type: string })[];
  closed: Promise<number>;
}

async function ticket(): Promise<string> {
  const response = await client.post('/ticket');
  return (await response.json<{ ticket: string }>()).ticket;
}

async function connect(withTicket: string): Promise<Page> {
  const response = await call('GET', `/cooks/${client.cook}/live?ticket=${withTicket}`, {
    headers: { Upgrade: 'websocket' },
  });
  expect(response.status).toBe(101);
  const socket = response.webSocket;
  if (!socket) throw new Error('No connection');
  const states: Page['states'] = [];
  socket.addEventListener('message', ({ data }) => {
    states.push(JSON.parse(data as string) as Page['states'][number]);
  });
  const closed = new Promise<number>((resolve) => {
    socket.addEventListener('close', ({ code }) => resolve(code));
  });
  socket.accept();
  return { socket, states, closed };
}

const settled = (page: Page, count: number) =>
  vi.waitFor(() => expect(page.states.length).toBeGreaterThanOrEqual(count));

test('a page gets the current state first, then every change', async () => {
  const page = await connect(await ticket());
  await settled(page, 1);
  expect(page.states[0]).toMatchObject({ type: 'state', v: 1, id: client.cook });
  await client.post('/shift', { minutes: 5 });
  await settled(page, 2);
  expect(page.states.at(-1)?.shiftMinutes).toBe(5);
});

test('a page hears something at every heartbeat', async () => {
  const page = await connect(await ticket());
  await settled(page, 1);
  await passSeconds(client.cook, live.heartbeatSeconds);
  await settled(page, 2);
});

test('a ticket works once', async () => {
  const once = await ticket();
  await settled(await connect(once), 1);
  const second = await connect(once);
  expect(await second.closed).toBe(4401);
  expect(second.states).toEqual([]);
});

test('a ticket used by two pages at once opens one connection', async () => {
  const once = await ticket();
  const pages = await Promise.all([connect(once), connect(once)]);
  const refused = await Promise.race(pages.map(({ closed }) => closed));
  expect(refused).toBe(4401);
  await vi.waitFor(() => expect(pages.filter(({ states }) => states.length > 0)).toHaveLength(1));
});

test('a ticket lapses', async () => {
  const late = await ticket();
  vi.setSystemTime(Date.now() + live.ticketSeconds * 1000);
  expect(await (await connect(late)).closed).toBe(4401);
});

test('a ticket for one cook does not open another', async () => {
  const old = await ticket();
  await client.post('/finish');
  client = await startCook('away');
  expect(await (await connect(old)).closed).toBe(4401);
});

test('signing a device out closes its connection and nobody else’s', async () => {
  const page = await connect(await ticket());
  const other = await signIn('Tablet');
  const response = await call('POST', `/cooks/${client.cook}/ticket`, { token: other.token });
  const staying = await connect((await response.json<{ ticket: string }>()).ticket);
  await call('DELETE', `/devices/${client.id}`, { token: other.token });
  expect(await page.closed).toBe(4403);
  await settled(staying, 1);
  expect(staying.socket.readyState).toBe(WebSocket.OPEN);
});

test('a signed-out device cannot use a ticket it already had', async () => {
  const kept = await ticket();
  const other = await signIn('Tablet');
  const response = await call('POST', `/cooks/${client.cook}/ticket`, { token: other.token });
  const theirs = (await response.json<{ ticket: string }>()).ticket;
  await call('DELETE', `/devices/${client.id}`, { token: other.token });
  expect(await (await connect(kept)).closed).toBe(4401);
  await settled(await connect(theirs), 1);
});

test('one screen too many is told so', async () => {
  for (let n = 0; n < live.maxConnections; n += 1) await connect(await ticket());
  expect(await (await connect(await ticket())).closed).toBe(4429);
});

test('ending the cook shows it as finished, then closes', async () => {
  const page = await connect(await ticket());
  await client.post('/finish');
  expect(await page.closed).toBe(4410);
  expect(page.states.at(-1)?.finished).toBe(true);
});
