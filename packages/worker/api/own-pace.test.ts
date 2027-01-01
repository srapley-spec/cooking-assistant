/** A cook of one dish through the API: at the cook's own pace, with timers that wait to be started. */
import type { CookState } from '@cooking-assistant/core';
import { afterEach, expect, test, vi } from 'vitest';
import { fakeOutside, freshStore, startCook } from '../test/app.ts';
import { cooking, type CookedClient } from '../test/cooked.ts';
import { expectKept } from '../test/contracts.ts';
import { newPlan } from '../test/private.ts';

afterEach(() => vi.useRealTimers());

const [starter] = newPlan.courses;
const oneDish = () => {
  fakeOutside();
  return cooking({ courses: starter ? [starter] : [] });
};
const stateOf = ({ get, cook }: CookedClient) => get<CookState>('GET', `/cooks/${cook}/state`);
const startPath = (cook: string, step: string) =>
  `/cooks/${cook}/steps/${encodeURIComponent(step)}/start`;

test('a meal of one dish is cooked at the cook’s own pace, and nothing in it starts itself', async () => {
  const client = await oneDish();
  vi.setSystemTime(new Date('2031-01-05T18:00:00Z'));
  const state = await stateOf(client);
  expect(state.rules.pace).toBe('own');
  expect(new Set(state.steps.map(({ status }) => status))).toEqual(new Set(['not-started']));
  expect(state).toMatchObject({ alerts: [], unconfirmed: [], behindMinutes: 0, problems: [] });
});

test('a timer starts when it is asked to, and can be put back, as agreed', async () => {
  const client = await oneDish();
  const timer = (await stateOf(client)).steps.find(({ kind }) => kind !== 'action');
  if (!timer) throw new Error('The invented soup has no timer');
  const started = await client.ask('POST', startPath(client.cook, timer.id), { start: true });
  const body = await started.clone().json<CookState>();
  await expectKept(started, 'cooks-start-step', 'ok');
  expect(body.steps.find(({ id }) => id === timer.id)).toMatchObject({
    ...{ status: 'under-way', startedAt: body.now, start: body.now },
  });
  const back = await client.get<CookState>('POST', startPath(client.cook, timer.id), {
    start: false,
  });
  expect(back.steps.find(({ id }) => id === timer.id)?.status).toBe('not-started');
});

test('a meal of several dishes keeps to the clock, and refuses a start as agreed', async () => {
  fakeOutside();
  await freshStore();
  const client = await startCook();
  const answer = await client.post(`/steps/${encodeURIComponent('example-roast/heat')}/start`, {
    start: true,
  });
  await expectKept(answer, 'cooks-start-step', 'conflict');
});
