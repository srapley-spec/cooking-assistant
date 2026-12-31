import { env } from 'cloudflare:workers';
import { runInDurableObject } from 'cloudflare:test';
import type { CookState, ProbeCurves } from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import live from '../config/live.json';
import { unwrap } from './outcome.ts';
import { cookObject } from '../store/cooks.ts';
import { fakeOutside, freshStore, house, startCook, type Client } from '../test/app.ts';
import { passSeconds, startClock } from '../test/clock.ts';

const ROASTING = 180;

let client: Client;
beforeEach(async () => {
  fakeOutside();
  startClock();
  await freshStore();
  client = await startCook();
});
afterEach(() => vi.useRealTimers());

const at = (secondsAgo = 0) => new Date(Date.now() - secondsAgo * 1000).toISOString();
const send = (...readings: object[]) => house('POST', '/ingest/readings', { readings });
const core = (value: number, time = at(), source = 'probe-1') => ({
  source,
  kind: 'core-temperature',
  value,
  at: time,
});
const oven = (temperature: number, state = 'on') => ({
  source: 'main-oven',
  kind: 'oven',
  setting: 'fan',
  temperature,
  state,
  at: at(),
});
const roast = ({ steps }: CookState) => steps.find(({ id }) => id === 'example-roast/roast');

test('readings appear on the cook, late ones do not replace newer ones', async () => {
  await passSeconds(client.cook, ROASTING);
  expect((await send(core(30))).status).toBe(204);
  await send(core(25, at(20)), core(30));
  expect((await client.state()).probes).toMatchObject([
    { number: 1, value: 30, target: 60, stale: false, forecast: null },
  ]);
});

test('a probe reaching its target ends the step and gives an alert', async () => {
  await passSeconds(client.cook, ROASTING);
  await send(core(59));
  expect(roast(await client.state())?.status).toBe('under-way');
  await passSeconds(client.cook, 10);
  await send(core(60));
  const state = await client.state();
  expect(roast(state)).toMatchObject({ status: 'due', reachedAt: at() });
  expect(state.alerts.map(({ text }) => text)).toContain(
    'Take the example roast out of the main oven.',
  );
});

test('a typed temperature counts like a probe’s', async () => {
  await passSeconds(client.cook, ROASTING);
  const response = await client.post('/readings', { probe: 1, value: 61 });
  expect(roast(await response.json())?.status).toBe('due');
});

test('a joint that is out and resting keeps its reading', async () => {
  await passSeconds(client.cook, ROASTING);
  await send(core(60));
  await client.post(`/steps/${encodeURIComponent('example-roast/roast')}`, { mark: 'done' });
  await passSeconds(client.cook, 10);
  await send(core(63));
  expect((await client.state()).probes[0]).toMatchObject({ number: 1, value: 63 });
});

test('a curve has one point a minute, and starts when the step does', async () => {
  await send(core(20));
  await passSeconds(client.cook, ROASTING);
  for (let n = 0; n < 7; n += 1) {
    await send(core(30 + n));
    await passSeconds(client.cook, 20);
  }
  const { curves } = await (await client.get('/curves')).json<ProbeCurves>();
  expect(curves).toMatchObject([{ number: 1, target: 60, label: 'Example roast, centre' }]);
  expect(curves[0]?.readings.map(({ value }) => value)).toEqual([32, 35, 36]);
});

test('the record of a cook has planned times, marks, curves and what was announced', async () => {
  await client.post('/shift', { minutes: 5 });
  await client.post('/finish');
  const history = unwrap(await cookObject(env, client.cook).history());
  const serve = 'example-roast/serve';
  const moved = history.steps.find(({ id }) => id === serve)?.start ?? '';
  expect(Date.parse(moved) - Date.parse(history.planned[serve]?.start ?? '')).toBe(300_000);
  expect(history).toMatchObject({
    plan: null,
    mode: 'home',
    shiftMinutes: 5,
    probes: [],
    announcements: [],
  });
});

test('a probe that has gone quiet is shown as stale', async () => {
  await passSeconds(client.cook, ROASTING);
  await send(core(30));
  await passSeconds(client.cook, live.staleProbeAfterSeconds + 1);
  expect((await client.state()).probes[0]?.stale).toBe(true);
});

test.each([
  ['matches', 160, 'on', true],
  ['is at another temperature', 180, 'on', false],
  ['is off', 160, 'off', false],
])('an oven that %s is compared with the step', async (_name, temperature, state, matches) => {
  await send(oven(temperature, state));
  const { ovens } = await client.state();
  expect(ovens.find(({ id }) => id === 'main-oven')).toMatchObject({
    expected: { mode: 'fan', temperature: 160 },
    matches,
  });
});

test('an oven says how hot it is inside, until it has been quiet for a while', async () => {
  await send({
    source: 'main-oven',
    kind: 'oven',
    setting: 'fan',
    measured: 152,
    ...{ state: 'on', at: at() },
  });
  const main = async () => (await client.state()).ovens.find(({ id }) => id === 'main-oven');
  expect(await main()).toMatchObject({ reported: { mode: 'fan', measured: 152 }, matches: null });
  await passSeconds(client.cook, live.staleOvenAfterSeconds + 1);
  await send(core(30));
  expect(await main()).toMatchObject({ reported: null, matches: null });
});

test('sources, kinds and fields it does not know are ignored', async () => {
  const response = await send(
    core(30, at(), 'toaster'),
    { source: 'probe-1', kind: 'humidity', percent: 40, at: at() },
    { ...oven(160), future: true },
  );
  expect(response.status).toBe(204);
  await runInDurableObject(cookObject(env, client.cook), (_cook, { storage }) => {
    const stored = storage.sql.exec('SELECT source, kind FROM readings').toArray();
    expect(stored).toEqual([{ source: 'main-oven', kind: 'oven' }]);
  });
});

test('a reading from the future is dropped', async () => {
  await passSeconds(client.cook, ROASTING);
  await send(core(99, at(-3600)));
  expect((await client.state()).probes[0]?.value).toBeNull();
});

test('a malformed reading is refused', async () => {
  expect((await send({ ...core(30), value: 'hot' })).status).toBe(422);
});

test('the house cannot flood the cook', async () => {
  const answers = [];
  for (let n = 0; n <= live.ingest.maxRequests; n += 1) answers.push((await send()).status);
  expect(answers.at(-1)).toBe(429);
});

test('with nothing cooking, the house is told to stop', async () => {
  expect(await (await house('GET', '/ingest/status')).json()).toEqual({ v: 1, active: true });
  await client.post('/finish');
  expect((await send(core(30))).status).toBe(409);
  expect(await (await house('GET', '/ingest/status')).json()).toEqual({ v: 1, active: false });
});
