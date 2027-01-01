import type { OvenControl } from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import config from '../config/house.json';
import { watch } from '../test/watch.ts';
import { fakeOutside, freshStore, house, startCook, type Client } from '../test/app.ts';
import { passSeconds, startClock } from '../test/clock.ts';
import type { HouseOrder } from './oven-orders.ts';

const { collectWithinSeconds, answerWithinSeconds, askedWithinSeconds } = config.ovenOrders;
const SMALL = 'small-oven';
const MAIN = 'main-oven';
const SET = { do: 'set', mode: 'fan', temperature: 180 };
const STOP = { do: 'stop' };

let client: Client;
let outside: ReturnType<typeof fakeOutside>;
beforeEach(async () => {
  outside = fakeOutside();
  startClock();
  await freshStore();
  client = await startCook();
});
afterEach(() => vi.useRealTimers());

const BOTH = [
  { oven: SMALL, can: true },
  { oven: MAIN, can: true },
];
const ask = (ovens: object[] = BOTH) => house('POST', '/ovens/next', { ovens });
const order = (oven: string, request: object) => client.post(`/ovens/${oven}`, request);
const answer = (id: string, result: object) => house('POST', `/ovens/${id}/result`, result);

/** What the house is given to do, or null. */
async function collect(ovens?: object[]): Promise<HouseOrder | null> {
  const response = await ask(ovens);
  return response.status === 204 ? null : response.json<HouseOrder>();
}

async function control(oven = SMALL): Promise<OvenControl | undefined> {
  return (await client.state()).ovens.find(({ id }) => id === oven)?.control;
}

test('an order goes to the house once, and its result comes back to the screens', async () => {
  await ask();
  expect((await order(SMALL, SET)).status).toBe(200);
  expect((await control())?.order).toMatchObject({ ...SET, status: 'sending' });
  const given = await collect();
  expect(given).toMatchObject({ ...SET, oven: SMALL });
  expect(Date.parse(given?.until ?? '') - Date.now()).toBe(collectWithinSeconds * 1000);
  expect(await collect()).toBeNull();
  expect((await answer(given?.id ?? '', { ok: true })).status).toBe(204);
  expect((await control())?.order).toMatchObject({ ...SET, status: 'done' });
});

test('nothing is sent to the house by a step beginning, or by any other change', async () => {
  await ask();
  await client.post(`/steps/${encodeURIComponent('example-roast/heat')}`, { mark: 'done' });
  await passSeconds(client.cook, 300);
  expect(await collect()).toBeNull();
  // The house comes for orders. It is never called with one.
  await order(SMALL, SET);
  for (const nudge of outside.nudges()) expect(await nudge.body).toBe('');
});

test('an order nobody came for lapses, and is never handed out late', async () => {
  await ask();
  await order(SMALL, SET);
  await passSeconds(client.cook, collectWithinSeconds + 1);
  expect(await collect()).toBeNull();
  expect((await control())?.order).toMatchObject({ status: 'failed', why: 'not-collected' });
});

test('an order the oven never confirmed is not given again, and says so', async () => {
  await ask();
  await order(SMALL, SET);
  const given = await collect();
  await passSeconds(client.cook, answerWithinSeconds + 1);
  expect(await collect()).toBeNull();
  expect((await control())?.order).toMatchObject({ status: 'failed', why: 'timeout' });
  await answer(given?.id ?? '', { ok: true });
  expect((await control())?.order).toMatchObject({ status: 'done' });
});

test.each([
  ['above the most', { ...SET, temperature: config.ovenOrders.temperature.max + 1 }],
  ['below the least', { ...SET, temperature: config.ovenOrders.temperature.min - 1 }],
  ['a fraction of a degree', { ...SET, temperature: 180.5 }],
  ['a mode it does not offer', { ...SET, mode: 'microwave' }],
  ['no temperature', { do: 'set', mode: 'fan' }],
  ['something else to do', { do: 'clean' }],
])('%s is refused, and nothing is sent', async (_name, request) => {
  await ask();
  expect((await order(SMALL, request)).status).toBe(422);
  expect(await collect()).toBeNull();
});

test('an oven takes no orders until the house asks for them, nor after it stops', async () => {
  expect(await control()).toBeUndefined();
  expect((await order(SMALL, SET)).status).toBe(409);
  await ask();
  expect(await control()).toMatchObject({ blocked: null, order: null });
  await passSeconds(client.cook, askedWithinSeconds + 1);
  expect(await control()).toBeUndefined();
  expect((await order(SMALL, SET)).status).toBe(409);
});

test.each([
  ['remote-off', 200],
  ['busy', 200],
  ['unreachable', 409],
])('an oven that is %s cannot be set; asking it to stop answers %i', async (why, stops) => {
  const ovens = [{ oven: SMALL, can: false, why }];
  await ask(ovens);
  expect(await control()).toMatchObject({ blocked: why });
  expect(await control(MAIN)).toBeUndefined();
  expect((await order(SMALL, SET)).status).toBe(409);
  expect((await order(SMALL, STOP)).status).toBe(stops);
});

test('a stop goes first, and goes past an order that is under way', async () => {
  await ask();
  await order(SMALL, SET);
  const first = await collect();
  expect((await order(SMALL, { ...SET, temperature: 200 })).status).toBe(409);
  await order(SMALL, STOP);
  expect(await collect()).toMatchObject({ oven: SMALL, do: 'stop' });
  // The answer to what was replaced says nothing about the stop.
  await answer(first?.id ?? '', { ok: true });
  expect((await control())?.order).toMatchObject({ do: 'stop', status: 'sending' });
});

test('a stop is handed out before an older order for the other oven', async () => {
  await ask();
  await order(MAIN, SET);
  await order(SMALL, STOP);
  expect(await collect()).toMatchObject({ oven: SMALL, do: 'stop' });
  expect(await collect()).toMatchObject({ oven: MAIN, do: 'set' });
});

test('a stop is never lost to a set that follows it', async () => {
  await ask();
  await order(SMALL, SET);
  await collect();
  await order(SMALL, STOP);
  expect((await order(SMALL, SET)).status).toBe(409);
  const stop = await collect();
  expect(stop).toMatchObject({ do: 'stop' });
  expect((await order(SMALL, SET)).status).toBe(409);
  await answer(stop?.id ?? '', { ok: true });
  expect((await order(SMALL, SET)).status).toBe(200);
});

test('a set nobody has come for gives way to the next, which goes alone', async () => {
  await ask();
  await order(SMALL, SET);
  expect((await order(SMALL, { ...SET, temperature: 200 })).status).toBe(200);
  expect(await collect()).toMatchObject({ temperature: 200 });
  expect(await collect()).toBeNull();
});

test('once an order is done the oven can be set again', async () => {
  await ask();
  await order(SMALL, SET);
  await answer((await collect())?.id ?? '', { ok: true });
  expect((await order(SMALL, { ...SET, temperature: 200 })).status).toBe(200);
  expect(await collect()).toMatchObject({ temperature: 200 });
});

test('the first answer about an order stands', async () => {
  await ask();
  await order(SMALL, SET);
  const id = (await collect())?.id ?? '';
  await answer(id, { ok: true });
  await answer(id, { ok: false, why: 'refused' });
  expect((await control())?.order).toMatchObject({ status: 'done' });
});

test('if the house goes silent after taking an order, the screen still says to check', async () => {
  await ask();
  await order(SMALL, SET);
  await collect();
  const silentFor = Math.max(askedWithinSeconds, answerWithinSeconds) + 1;
  await passSeconds(client.cook, silentFor);
  const unconfirmed = { status: 'failed', why: 'timeout' };
  expect(await control()).toMatchObject({ blocked: 'unreachable', order: unconfirmed });
  await passSeconds(client.cook, 300);
  const { degraded } = await client.state();
  expect(degraded).toBe(true);
  expect(await control()).toMatchObject({ blocked: 'unreachable', order: unconfirmed });
  expect((await order(SMALL, SET)).status).toBe(409);
});

test('screens are told when what can be set changes, and not each time the house asks', async () => {
  const page = await watch(client);
  await vi.waitFor(() => expect(page.states).toHaveLength(1));
  await ask();
  await vi.waitFor(() => expect(page.states).toHaveLength(2));
  await ask();
  await ask([{ oven: SMALL, can: false, why: 'busy' }]);
  await vi.waitFor(() => expect(page.states).toHaveLength(3));
  const shown = page.states.at(-1)?.ovens.find(({ id }) => id === SMALL);
  expect(shown?.control?.blocked).toBe('busy');
});

test('an oven can be set while the house has nothing to report', async () => {
  await passSeconds(client.cook, 300);
  await ask();
  const state = await client.state();
  expect(state.degraded).toBe(true);
  expect(state.ovens.map(({ control }) => control?.blocked)).toEqual([null, null]);
});

test('names this app does not know are ignored', async () => {
  await ask([...BOTH, { oven: 'toaster', can: true }]);
  for (const name of ['toaster', 'constructor']) {
    expect((await order(name, STOP)).status).toBe(409);
  }
});

test('a cook somewhere else never sends an order home', async () => {
  await client.post('/finish');
  expect((await ask()).status).toBe(409);
  client = await startCook('away');
  expect((await ask()).status).toBe(409);
  expect((await order(SMALL, SET)).status).toBe(409);
});

test('an order left waiting when the cook ends is never handed out', async () => {
  await ask();
  await order(SMALL, SET);
  await client.post('/finish');
  client = await startCook();
  expect(await collect()).toBeNull();
});
