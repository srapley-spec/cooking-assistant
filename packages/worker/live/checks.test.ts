/** What people are told while a probe is short of its target, or silent. */
import type { DeviceAlerts, LiveStep } from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import timings from '../config/alerts.json';
import live from '../config/live.json';
import { call, fakeOutside, freshStore, house, startCook, type Client } from '../test/app.ts';
import { passSeconds, startClock } from '../test/clock.ts';
import { noticeTargets } from './probes.ts';
import type { Point } from './readings.ts';

const ROAST = 'example-roast/roast';
const CHECK = 'Check the temperature. Example roast, centre: it should reach 60 degrees.';
const CARVE = 'The example roast has rested. Carve it.';
// The example's roast is planned to end after 18 minutes, and to rest for 8. Late, it rests for 5,
// the least it can, because a hold gives up its spare time first.
const ROAST_ENDS = 18 * 60;
const SHORTEST_REST = 5 * 60_000;

let client: Client;
let outside: ReturnType<typeof fakeOutside>;
beforeEach(async () => {
  outside = fakeOutside();
  startClock();
  await freshStore();
});
afterEach(() => vi.useRealTimers());

const probe = (value: number) => ({
  source: 'probe-1',
  kind: 'core-temperature',
  value,
  at: new Date().toISOString(),
});
/** Time passes at home, with the probe reporting, or saying nothing while the house is there. */
async function pass(seconds: number, value?: number) {
  for (let left = seconds; left > 0; left -= 60) {
    await passSeconds(client.cook, Math.min(left, 60));
    const readings = value === undefined ? [] : [probe(value)];
    expect((await house('POST', '/ingest/readings', { readings })).status).toBe(204);
  }
}
const texts = async () => (await client.state()).alerts.map(({ text }) => text);
const planned = async () =>
  (await (await call('GET', '/cooks/active/alerts', { token: client.token })).json<DeviceAlerts>())
    .alerts;

test('nobody is told to carve a roast that is still in the oven', async () => {
  client = await startCook();
  await pass(30 * 60, 40);
  expect((await texts()).join(' ')).not.toMatch(/Carve|Bring everything|Check/);
  const { steps, unconfirmed } = await client.state();
  expect(steps.find(({ id }) => id === 'example-roast/rest')?.status).toBe('not-started');
  expect(unconfirmed).not.toContain('example-roast/rest');
});

test('when a late roast is done, its rest starts then', async () => {
  client = await startCook();
  await pass(30 * 60, 40);
  await pass(60, 60);
  const carve = (await planned()).find(({ body }) => body.startsWith(CARVE));
  expect(Date.parse(carve?.at ?? '') - Date.now()).toBe(SHORTEST_REST);
});

test('a late roast someone checked by hand moves its rest too', async () => {
  client = await startCook('away');
  await passSeconds(client.cook, 30 * 60);
  await client.post(`/steps/${encodeURIComponent(ROAST)}`, { mark: 'done' });
  const carve = (await planned()).find(({ body }) => body.startsWith(CARVE));
  expect(Date.parse(carve?.at ?? '') - Date.now()).toBe(SHORTEST_REST);
});

test('away, a phone can schedule the check, and a low reading asks again later', async () => {
  client = await startCook('away');
  const check = async () => (await planned()).find(({ body }) => body === CHECK);
  expect(Date.parse((await check())?.at ?? '') - Date.now()).toBe(ROAST_ENDS * 1000);
  await passSeconds(client.cook, ROAST_ENDS + 30);
  expect(await texts()).toContain(CHECK);
  expect(await check()).toBeUndefined();
  await client.post('/readings', { probe: 1, value: 52 });
  expect(Date.parse((await check())?.at ?? '') - Date.now()).toBe(
    timings.recheckAfterMinutes * 60_000,
  );
  await passSeconds(client.cook, 60);
  await client.post('/readings', { probe: 1, value: 60 });
  expect(await check()).toBeUndefined();
});

test('at home, a silent probe brings the check from the speaker', async () => {
  client = await startCook();
  await pass(ROAST_ENDS - 60);
  expect((await planned()).map(({ body }) => body)).not.toContain(CHECK);
  expect(await texts()).not.toContain(CHECK);
  await pass(60 + timings.speakerDelaySeconds);
  expect(await (await house('GET', '/speak/next')).json()).toMatchObject({ text: CHECK });
});

test('a house that goes quiet brings the check to the phones', async () => {
  client = await startCook();
  await pass(60 * 10, 40);
  outside.sent.length = 0;
  await passSeconds(client.cook, 8 * 60);
  const state = await client.state();
  expect(state.degraded).toBe(true);
  expect(state.alerts.map(({ text }) => text)).toContain(CHECK);
  expect(outside.nudges()).toHaveLength(0);
});

const T0 = '2027-01-03T12:00:00.000Z';
const step: LiveStep = {
  ...{ id: 'joint', recipeId: 'example', text: 'Roast', start: T0, end: T0 },
  ...{ kind: 'probe', changed: false },
  probes: [
    { number: 1, label: 'Thick end', target: 60 },
    { number: 2, label: 'Thin end', target: 60 },
  ],
};
const curves =
  (...values: number[]) =>
  (number: number): Point[] => [{ at: T0, value: values[number - 1] ?? 0 }];
const reached = (over: Partial<LiveStep>, marks = {}, ...values: number[]) =>
  noticeTargets([{ ...step, ...over }], marks, curves(...values), T0)[0]?.reachedAt;

test('a step that needs all its probes waits for the last, and any other for the first', () => {
  expect(reached({ allProbes: true }, {}, 61, 50)).toBeUndefined();
  expect(reached({ allProbes: true }, {}, 61, 60)).toBe(T0);
  expect(reached({}, {}, 61, 50)).toBe(T0);
});

test('a step somebody has marked is left as it is', () => {
  const marks = { joint: { mark: 'done', at: T0, by: 'shared' } };
  expect(reached({}, marks, 61, 61)).toBeUndefined();
});

test('a check comes no sooner than the probe counts as silent', async () => {
  client = await startCook();
  await pass(ROAST_ENDS - 60, 40);
  await pass(live.staleProbeAfterSeconds - 60);
  expect(await texts()).not.toContain(CHECK);
  await pass(60);
  expect(await texts()).toContain(CHECK);
});
