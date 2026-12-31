/** Saying which probe is in what, during a cook. */
import type { CookState, CookStep } from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { call, fakeOutside, freshStore, house, startCook, type Client } from '../test/app.ts';
import { passSeconds, startClock } from '../test/clock.ts';

const ROAST = 'example-roast/roast';
const STEAM = 'example-vegetables/steam';
const HEAT = 'example-roast/heat';
const CENTRE = 'Example roast, centre';
const THIGH = 'Example roast, thigh';
const BIRD = 'example-bird';

let client: Client;
beforeEach(async () => {
  fakeOutside();
  startClock();
  await freshStore();
  client = await startCook();
});
afterEach(() => vi.useRealTimers());

const put = (number: number, place: object | null) => client.put(`/probes/${number}`, { place });
async function putIn(number: number, place: object | null): Promise<CookState> {
  const response = await put(number, place);
  expect(response.status).toBe(200);
  return response.json();
}
const thigh = { stepId: ROAST, label: THIGH, target: 65, food: null };
const mark = (id: string, as = 'done') =>
  client.post(`/steps/${encodeURIComponent(id)}`, { mark: as });

const stepIn = ({ steps }: CookState, id: string): CookStep => {
  const step = steps.find((one) => one.id === id);
  if (!step) throw new Error(`No step ${id}`);
  return step;
};
/** By place: the number of the probe in it. */
const where = (state: CookState, id = ROAST) =>
  Object.fromEntries((stepIn(state, id).probes ?? []).map(({ label, number }) => [label, number]));

/** Time passes a minute at a time, with these probes reporting. */
async function pass(minutes: number, values: Record<number, number>) {
  for (let left = minutes; left > 0; left -= 1) {
    await passSeconds(client.cook, 60);
    const at = new Date().toISOString();
    const readings = Object.entries(values).map(([number, value]) => ({
      ...{ source: `probe-${number}`, kind: 'core-temperature', value, at },
    }));
    expect((await house('POST', '/ingest/readings', { readings })).status).toBe(204);
  }
}

const numbers = ({ probes, spareProbes = [] }: CookState) =>
  [...probes, ...spareProbes].map(({ number }) => number).sort();

test('every probe is there, and one in nothing still says what it reads', async () => {
  await pass(1, { 1: 20, 3: 31.5 });
  const state = await client.state();
  expect(numbers(state)).toEqual([1, 2, 3, 4]);
  expect(state.spareProbes).toContainEqual({ number: 3, value: 31.5 });
  expect(state.spareProbes).toContainEqual({ number: 2, value: null });
});

test('a joint with a probe in two parts is ready only when both are', async () => {
  await pass(4, { 1: 30, 2: 30 });
  const state = await putIn(2, thigh);
  expect(where(state)).toEqual({ [CENTRE]: 1, [THIGH]: 2 });
  await pass(2, { 1: 61, 2: 50 });
  expect(stepIn(await client.state(), ROAST).reachedAt).toBeUndefined();
  expect((await client.state()).probes.map(({ label, value }) => [label, value])).toEqual([
    [CENTRE, 61],
    [THIGH, 50],
  ]);
  await pass(1, { 1: 61, 2: 65 });
  expect(stepIn(await client.state(), ROAST).reachedAt).toBeDefined();
});

test('four probes can be in four things at once, each with its own target', async () => {
  await pass(3, { 1: 20, 2: 20, 3: 20, 4: 20 });
  await putIn(2, thigh);
  await client.post('/timers', { text: 'Take the example fish out', minutes: 30 });
  const fish = (await client.state()).steps.find(({ recipeId }) => recipeId === null)?.id ?? '';
  await putIn(3, { stepId: fish, label: 'Example fish', target: 55, food: null });
  await putIn(4, { stepId: STEAM, label: 'Example potato', target: 95, food: null });
  await pass(15, { 1: 30, 2: 31, 3: 32, 4: 33 });
  const { probes, spareProbes } = await client.state();
  expect(probes.map(({ number, label, value, target }) => [number, label, value, target])).toEqual([
    [1, CENTRE, 30, 60],
    [2, THIGH, 31, 65],
    [3, 'Example fish', 32, 55],
    [4, 'Example potato', 33, 95],
  ]);
  expect(spareProbes).toEqual([]);
  await pass(1, { 1: 31, 2: 32, 3: 56, 4: 34 });
  const reached = (await client.state()).steps.filter(({ reachedAt }) => reachedAt);
  expect(reached.map(({ id }) => id)).toEqual([fish]);
});

test('what a probe read in something else does not count for what it is put in', async () => {
  await pass(4, { 1: 30, 2: 90 });
  const state = await putIn(2, thigh);
  expect(state.probes.find(({ number }) => number === 2)?.value).toBeNull();
  await putIn(1, null);
  // Still hot from what it was in.
  await passSeconds(client.cook, 20);
  const readings = [
    { source: 'probe-2', kind: 'core-temperature', value: 80, at: new Date().toISOString() },
  ];
  await house('POST', '/ingest/readings', { readings });
  expect(stepIn(await client.state(), ROAST).reachedAt).toBeUndefined();
  await pass(1, { 1: 30, 2: 40 });
  expect(stepIn(await client.state(), ROAST).reachedAt).toBeUndefined();
});

test('two probes the wrong way round change places', async () => {
  await pass(4, { 1: 30, 2: 40 });
  await putIn(2, thigh);
  const state = await putIn(2, { stepId: ROAST, label: CENTRE });
  expect(where(state)).toEqual({ [CENTRE]: 2, [THIGH]: 1 });
  expect(state.probes.find(({ number }) => number === 1)).toMatchObject({ target: 65 });
});

test('the probe the plan chose can be another one, and is then free', async () => {
  await pass(4, { 1: 30, 3: 40 });
  const state = await putIn(3, { stepId: ROAST, label: CENTRE });
  expect(where(state)).toEqual({ [CENTRE]: 3 });
  expect(state.spareProbes?.map(({ number }) => number)).toEqual([1, 2, 4]);
  expect(state.problems).toEqual([]);
});

test('food called ready by the wrong probe is waited for again', async () => {
  await pass(4, { 1: 61, 3: 40 });
  expect(stepIn(await client.state(), ROAST).reachedAt).toBeDefined();
  const state = await putIn(3, { stepId: ROAST, label: CENTRE });
  expect(stepIn(state, ROAST).reachedAt).toBeUndefined();
  await pass(1, { 1: 61, 3: 40 });
  expect(stepIn(await client.state(), ROAST).status).toBe('under-way');
});

test('a probe moved on from food that is ready leaves that ready, with its readings', async () => {
  await pass(16, { 1: 50 });
  await pass(1, { 1: 61 });
  const state = await putIn(1, { stepId: STEAM, label: 'Example potato', target: 95, food: null });
  expect(stepIn(state, ROAST).reachedAt).toBeDefined();
  expect(state.problems).toEqual([]);
  expect(state.probes).toMatchObject([{ number: 1, label: 'Example potato' }]);
  await pass(1, { 1: 55 });
  await pass(2, { 1: 40 });
  const { curves } = await (
    await client.get('/curves')
  ).json<{ curves: { label: string; readings: { value: number }[] }[] }>();
  const last = Object.fromEntries(curves.map((one) => [one.label, one.readings.at(-1)?.value]));
  expect(last).toEqual({ [CENTRE]: 61, 'Example potato': 40 });
});

test('a timer waits for its probe, and is a timer again when that comes out', async () => {
  await mark(HEAT);
  await client.put(`/timers/${encodeURIComponent(STEAM)}`, { minutes: 4 });
  const before = stepIn(await client.state(), STEAM);
  const place = { stepId: STEAM, label: 'Example potato', target: 95, food: null };
  expect(stepIn(await putIn(2, place), STEAM).kind).toBe('probe');
  const after = stepIn(await putIn(2, null), STEAM);
  expect(after).toMatchObject({ kind: before.kind, end: before.end });
  expect(after.probes).toEqual([]);
  expect(after.places).toEqual([]);
});

test('a place of the recipe with no probe in it is still listed', async () => {
  const state = await putIn(1, null);
  expect(stepIn(state, ROAST)).toMatchObject({ probes: [], places: [{ label: CENTRE }] });
  expect(numbers(state)).toEqual([1, 2, 3, 4]);
  expect(where(await putIn(4, { stepId: ROAST, label: CENTRE }))).toEqual({ [CENTRE]: 4 });
});

test('a kind of food brings its own safe temperature, which nobody can go below', async () => {
  const bird = { ...thigh, food: BIRD };
  expect((await put(2, { ...bird, target: 57 })).status).toBe(422);
  const state = await putIn(2, bird);
  expect(stepIn(state, ROAST).probes).toContainEqual(
    expect.objectContaining({ number: 2, hold: { minimum: 58, minutes: 2 } }),
  );
});

test.each([
  ['a part that is not there needs a target', 2, { stepId: ROAST, label: 'Wing' }, 422],
  ['a part that is there keeps its target', 2, { ...thigh, label: CENTRE }, 409],
  ['a kind of food nobody knows', 2, { ...thigh, food: 'made-up' }, 422],
  ['resting is not cooking', 2, { ...thigh, stepId: 'example-roast/rest' }, 422],
  ['a step that is not there', 2, { ...thigh, stepId: 'made-up' }, 404],
  ['a probe that is not there', 9, thigh, 404],
])('refused: %s', async (_, number, place, status) => {
  const before = await client.state();
  expect((await put(number, place)).status).toBe(status);
  expect(await client.state()).toMatchObject({ probes: before.probes });
});

test('a temperature typed in straight away counts, and nobody is told to check before it settles', async () => {
  await pass(25, { 1: 30, 2: 30 });
  const state = await putIn(2, { stepId: ROAST, label: CENTRE });
  expect(state.alerts.map(({ text }) => text).join(' ')).not.toContain('Check the temperature');
  await passSeconds(client.cook, 10);
  await client.post('/readings', { probe: 2, value: 45 });
  expect((await client.state()).probes).toMatchObject([{ number: 2, value: 45 }]);
});

test('a step somebody finished takes no probe', async () => {
  await mark(ROAST);
  expect((await put(2, thigh)).status).toBe(409);
});

test('only a device that is signed in can say so', async () => {
  const path = `/cooks/${client.cook}/probes/2`;
  expect((await call('PUT', path, { body: { place: null } })).status).toBe(401);
});
