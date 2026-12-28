/** A cook started from a stored plan, through the same endpoints as any other. */
import {
  genericKitchen,
  type CookState,
  type LiveStep,
  type SavedPlan,
} from '@cooking-assistant/core';
import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { plannedTimeline } from '../meals/timeline.ts';
import { cookObject } from '../store/cooks.ts';
import { unwrap } from './outcome.ts';
import { seedFor } from './seeds.ts';
import { kitchen, newPlan, privateClient, type PrivateClient } from '../test/private.ts';

const MIX = 'example-roast/example-butter/mix';
let client: PrivateClient;
let plan: string;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2031-01-05T09:00:00Z') });
  client = await privateClient();
  const saved = await client.get<SavedPlan>('POST', '/plans', { plan: newPlan });
  plan = saved.plan.id;
});
afterEach(() => vi.useRealTimers());

async function start(mode = 'home') {
  const { id } = await client.get<{ id: string }>('POST', '/cooks', { plan, mode });
  return { id, state: await client.get<CookState>('GET', `/cooks/${id}/state`) };
}

test('the cook has every timed step of the plan, with the same ids and times', async () => {
  const { timeline } = await plannedTimeline(env, plan, 'home');
  const { state } = await start();
  const times = (steps: { id: string; start: string; end: string }[]) =>
    steps.map(({ id, start: from, end }) => [id, Date.parse(from), Date.parse(end)]);
  expect(times(state.steps)).toEqual(times(timeline.steps));
  expect(state.steps.every(({ start: from }) => from.endsWith('Z'))).toBe(true);
  expect(state.courses.map(({ name }) => name)).toEqual(['Starter', 'Main']);
});

test('a step keeps what the kitchen needs to know about it', async () => {
  const { state } = await start();
  const step = (id: string) => state.steps.find((item) => item.id.endsWith(id));
  expect(step('/heat')).toMatchObject({
    equipment: 'main-oven',
    setting: { mode: 'fan', temperature: 160 },
    after: ['example-roast/prep'],
  });
  expect(step('/roast')?.probes?.[0]).toHaveProperty('number', 1);
  expect(step('/steam-soft')?.method).toContain('Soft: for 2.');
});

test('a step keeps its limits on time, so that re-timing can protect it', async () => {
  const { timeline } = await plannedTimeline(env, plan, 'home');
  const { state } = await start();
  type Limits = Pick<LiveStep, 'id' | 'minutes' | 'maxMinutes' | 'dueBy'>;
  const limits = (steps: Limits[]) =>
    steps.map(({ id, minutes, maxMinutes, dueBy }) => ({
      ...{ id, minutes, maxMinutes },
      dueBy: dueBy && Date.parse(dueBy),
    }));
  expect(limits(state.steps)).toEqual(limits(timeline.steps));
  expect(state.steps.some(({ maxMinutes }) => maxMinutes !== undefined)).toBe(true);
  expect(state.steps.some(({ dueBy }) => dueBy?.endsWith('Z'))).toBe(true);
});

test('a step the meal needs by a time keeps it, so that lateness can be told', async () => {
  const { timeline } = await plannedTimeline(env, plan, 'home');
  const { state } = await start();
  const dueBy = (steps: { id: string; dueBy?: string }[]) =>
    steps.map(({ id, dueBy: by }) => [id, by === undefined ? null : Date.parse(by)]);
  expect(dueBy(state.steps)).toEqual(dueBy(timeline.steps));
  expect(state.steps.some(({ dueBy: by }) => by !== undefined)).toBe(true);
});

test('the kitchen it is cooked in is never sent out', async () => {
  const { state } = await start();
  expect(state).not.toHaveProperty('kitchen');
});

test('the cook does not carry the plan’s id where it could become public', async () => {
  const { id } = await start();
  expect(id).not.toContain(plan);
  expect(id).toMatch(/^example-lunch-2031-01-05-/);
});

test('its history names the plan and the recipes as they were', async () => {
  const { id } = await start();
  const history = await cookObject(env, id).history();
  expect(history).toMatchObject({ ok: true, value: { plan } });
  const { pins } = await plannedTimeline(env, plan, 'home');
  expect(history).toMatchObject({ value: { pins } });
});

test('its history has what was done beforehand', async () => {
  const at = `/plans/${plan}/steps/${encodeURIComponent(MIX)}`;
  await client.get('POST', at, { mark: 'done' });
  const { id } = await start();
  const history = unwrap(await cookObject(env, id).history());
  const { timeline } = await plannedTimeline(env, plan, 'home');
  expect(history.prep.map((row) => row.id)).toEqual(timeline.prep.map((row) => row.id));
  expect(history.prep.find((row) => row.id === MIX)?.marked).toMatchObject({ mark: 'done' });
});

test('the kitchen and the rule for hot food come with the plan, and the kitchen stays private', async () => {
  await client.get('PUT', '/private/kitchen', { revision: 0, kitchen });
  const seed = await seedFor(env, { plan, mode: 'home', now: '2031-01-05T09:00:00Z' });
  expect(seed.kitchen).toEqual(kitchen);
  expect(seed.hotHolding).toMatchObject({ minimum: 60 });
  const away = await seedFor(env, { plan, mode: 'away', now: '2031-01-05T09:00:00Z' });
  expect(away.kitchen).toEqual(genericKitchen);
  const { state } = await start();
  expect(state).not.toHaveProperty('kitchen');
  expect(await client.get('GET', `/plans/${plan}/timeline`)).not.toHaveProperty('kitchenList');
});

test('a plan for home can be cooked somewhere else', async () => {
  const { state } = await start('away');
  expect(state.mode).toBe('away');
  expect(state.steps.length).toBeGreaterThan(0);
});

test('a plan that does not exist starts nothing', async () => {
  const response = await client.ask('POST', '/cooks', { plan: 'gone', mode: 'home' });
  expect(response.status).toBe(404);
  expect((await client.ask('GET', '/cooks/active')).status).toBe(204);
});
