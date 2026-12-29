import { env } from 'cloudflare:workers';
import { beforeEach, expect, test, vi } from 'vitest';
import type { CookState } from '@cooking-assistant/core';
import { seedFor } from '../live/seeds.ts';
import { cookObject } from '../store/cooks.ts';
import { call, fakeOutside, freshStore, startCook, type Client } from '../test/app.ts';

const STEP = 'example-vegetables/chop';
const stepPath = (id: string) => `/steps/${encodeURIComponent(id)}`;
const step = (state: CookState, id: string) => state.steps.find((item) => item.id === id);

let client: Client;
beforeEach(async () => {
  fakeOutside();
  await freshStore();
  client = await startCook();
});

test('a new cook is the active one, with its clock running', async () => {
  const active = await call('GET', '/cooks/active', { token: client.token });
  expect(await active.json()).toEqual({ v: 1, id: client.cook });
  const state = await client.state();
  expect(state).toMatchObject({ v: 1, mode: 'home', degraded: false, finished: false });
  expect(step(state, 'example-roast/heat')?.status).toBe('under-way');
  expect(step(state, STEP)?.status).toBe('not-started');
});

test('a second cook cannot start until the first has finished', async () => {
  const start = () =>
    call('POST', '/cooks', { token: client.token, body: { plan: 'example', mode: 'away' } });
  expect((await start()).status).toBe(409);
  expect((await client.post('/finish')).status).toBe(200);
  expect((await start()).status).toBe(201);
});

test('two cooks started at the same moment give one cook', async () => {
  await client.post('/finish');
  const start = () =>
    call('POST', '/cooks', { token: client.token, body: { plan: 'example', mode: 'away' } });
  const statuses = (await Promise.all([start(), start()])).map(({ status }) => status);
  expect(statuses.sort()).toEqual([201, 409]);
});

test('a cook that fails to start does not stand in the way of the next', async () => {
  await client.post('/finish');
  const start = () =>
    call('POST', '/cooks', { token: client.token, body: { plan: 'example', mode: 'away' } });
  const taken = '00000000-0000-4000-8000-000000000000';
  const sameId = vi.spyOn(crypto, 'randomUUID').mockReturnValue(taken);
  const seed = await seedFor(env, {
    ...{ plan: 'example', mode: 'away' },
    now: new Date().toISOString(),
  });
  await cookObject(env, seed.id).start(seed);
  expect((await start()).status).toBe(409);
  sameId.mockRestore();
  expect((await call('GET', '/cooks/active', { token: client.token })).status).toBe(204);
  expect((await start()).status).toBe(201);
});

test('a step can be marked twice, keeps the first time, and can be undone', async () => {
  const first = await (await client.post(stepPath(STEP), { mark: 'done' })).json<CookState>();
  expect(step(first, STEP)).toMatchObject({ status: 'done', marked: { by: 'shared' } });
  const again = await client.post(stepPath(STEP), { mark: 'done' });
  expect(again.status).toBe(200);
  expect(step(await again.json(), STEP)?.marked).toEqual(step(first, STEP)?.marked);
  const undone = await (await client.post(stepPath(STEP), { mark: 'undo' })).json<CookState>();
  expect(step(undone, STEP)?.status).toBe('not-started');
});

test('a mark made without signal keeps its own time, if that time is possible', async () => {
  const at = new Date().toISOString();
  const marked = await client.post(stepPath(STEP), { mark: 'done', at });
  expect(step(await marked.json(), STEP)?.marked?.at).toBe(at);
  for (const wrong of ['2020-01-01T00:00:00Z', '2099-01-01T00:00:00Z']) {
    expect((await client.post(stepPath(STEP), { mark: 'skipped', at: wrong })).status).toBe(422);
  }
});

test('running late moves what has not started, and the time to eat', async () => {
  const before = await client.state();
  const after = await (await client.post('/shift', { minutes: 10 })).json<CookState>();
  const start = (state: CookState, id: string) => Date.parse(step(state, id)?.start ?? '');
  expect(start(after, STEP) - start(before, STEP)).toBe(600_000);
  expect(start(after, 'example-roast/heat')).toBe(start(before, 'example-roast/heat'));
  expect(after.shiftMinutes).toBe(10);
});

test('a timer can be added and given a new time', async () => {
  const added = await (
    await client.post('/timers', { text: 'Stir the sauce', minutes: 5 })
  ).json<CookState>();
  const timer = added.steps.find(({ recipeId }) => recipeId === null);
  expect(timer).toMatchObject({ text: 'Stir the sauce', status: 'under-way' });
  expect(added.changes).toEqual([]);
  const changed = await client.put(`/timers/${timer?.id ?? ''}`, { minutes: 1 });
  const end = step(await changed.json(), timer?.id ?? '')?.end ?? '';
  expect(Date.parse(end)).toBeLessThan(Date.parse(timer?.end ?? ''));
});

test.each([
  ['a step that does not exist', 'POST', '/steps/none', { mark: 'done' }, 404],
  ['a mark that does not exist', 'POST', '/steps/none', { mark: 'eaten' }, 422],
  ['a timer of no length', 'POST', '/timers', { text: 'x', minutes: 0 }, 422],
  [
    'a new time for a step that is not a timer',
    'PUT',
    `/timers/${encodeURIComponent(STEP)}`,
    { minutes: 1 },
    422,
  ],
  ['a probe that does not exist', 'POST', '/readings', { probe: 9, value: 20 }, 422],
  ['a change that does not exist', 'POST', '/undo/none', undefined, 404],
  [
    'publishing a cook that has no plan',
    'POST',
    '/finish',
    { publish: { notes: true, feedback: false, photos: [], fingerprint: 'x' } },
    409,
  ],
] as const)('refuses %s', async (_name, method, path, body, status) => {
  const response = await (method === 'PUT' ? client.put(path, body) : client.post(path, body));
  expect(response.status).toBe(status);
});

test('a cook that does not exist is not found, and is not created by asking', async () => {
  expect((await call('GET', '/cooks/made-up/state', { token: client.token })).status).toBe(404);
});

test('a finished cook can be read but not changed', async () => {
  await client.post('/finish');
  expect((await client.state()).finished).toBe(true);
  expect((await client.post(stepPath(STEP), { mark: 'done' })).status).toBe(409);
  expect((await call('GET', '/cooks/active', { token: client.token })).status).toBe(204);
  expect((await client.post('/finish')).status).toBe(200);
});
