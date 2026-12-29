/** One shopping list for several meals, against the invented recipes. */
import { env } from 'cloudflare:workers';
import type { ListedPlan } from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { FIRST_DAY, NEXT_DAY, soupAlone, twoMeals, type TwoMeals } from '../test/meals.ts';
import { newPlan } from '../test/private.ts';

let client: TwoMeals['client'];
let lunch: string;
let soup: string;
let list: TwoMeals['list'];
let line: TwoMeals['line'];
let say: TwoMeals['say'];
let send: TwoMeals['send'];
beforeEach(async () => {
  ({ client, lunch, soup, list, line, say, send } = await twoMeals());
});
afterEach(() => vi.useRealTimers());

test('meals on different days share one list, which says what each needs', async () => {
  const { meals } = await list();
  expect(meals.map(({ plan }) => plan)).toEqual([lunch, soup]);
  const leeks = await line('leeks-count');
  expect(leeks.meals.map(({ plan }) => plan)).toEqual([lunch, soup]);
  const [first, second] = leeks.meals;
  expect(leeks.quantity).toBe((first?.quantity ?? 0) + (second?.quantity ?? 0));
  expect((await line('eggs-count')).meals.map(({ plan }) => plan)).toEqual([lunch]);
});

test('the days asked for decide which meals are on it, both ends included', async () => {
  const plansOn = async (query: string) => (await list(query)).meals.map(({ plan }) => plan);
  expect(await plansOn(`from=${NEXT_DAY}`)).toEqual([soup]);
  expect(await plansOn(`from=${FIRST_DAY}&to=${FIRST_DAY}`)).toEqual([lunch]);
  expect(await plansOn(`from=${FIRST_DAY}&to=${NEXT_DAY}`)).toEqual([lunch, soup]);
  expect(await plansOn(`plan=${soup}`)).toEqual([soup]);
  expect(await list('from=2032-01-01')).toMatchObject({ meals: [], lines: [] });
});

test.each(['', 'from=soon', 'to=2031-01-05', `from=${FIRST_DAY}&to=later`])(
  'asking for "%s" is refused',
  async (query) => {
    expect((await client.ask('GET', `/shopping?${query}`)).status).toBe(422);
  },
);

test('something in the house is so for the meals named, here and on their own lists', async () => {
  expect((await say('leeks-count', 'have', [lunch])).status).toBe(204);
  expect(await line('leeks-count')).toMatchObject({
    state: 'to-buy',
    meals: [{ state: 'have' }, { state: 'to-buy' }],
  });
  await say('leeks-count', 'have');
  expect((await line('leeks-count')).state).toBe('have');
  expect((await list()).meals).toMatchObject([{ have: 1 }, { have: 1 }]);
  const own = await client.get<{ lines: { id: string; have: boolean }[] }>(
    'GET',
    `/plans/${soup}/shopping`,
  );
  expect(own.lines.find(({ id }) => id === 'leeks-count')?.have).toBe(true);
  await say('leeks-count', 'undo-have');
  expect((await line('leeks-count')).state).toBe('to-buy');
});

test('what was sent is not sent again, unless it is taken back or more is needed', async () => {
  await send('leeks-count');
  expect(await line('leeks-count')).toMatchObject({ state: 'sent', toSend: null });
  await client.get('PUT', `/plans/${soup}`, {
    revision: 1,
    plan: { ...soupAlone(), id: soup, headCount: newPlan.headCount * 2 },
  });
  const grown = await line('leeks-count');
  expect(grown).toMatchObject({ state: 'to-buy', meals: [{ state: 'sent' }, { state: 'to-buy' }] });
  expect(grown.meals[1]?.grownFrom).toBe('4.5 leeks');
  expect(grown.toSend).toBe('4.5 leeks');
  await send('leeks-count');
  expect((await line('leeks-count')).state).toBe('sent');
  await say('leeks-count', 'undo-sent', [soup]);
  expect((await line('leeks-count')).toSend).toBe('9 leeks');
});

test('back from the shop, everything named is in the house at once', async () => {
  const lines = [
    { plan: lunch, line: 'leeks-count' },
    { plan: soup, line: 'leeks-count' },
    { plan: lunch, line: 'eggs-count' },
    { plan: 'gone', line: 'eggs-count' },
  ];
  expect((await client.ask('POST', '/shopping/bought', { lines })).status).toBe(204);
  expect((await line('leeks-count')).state).toBe('have');
  expect((await line('eggs-count')).state).toBe('have');
  expect((await line('stock-ml')).state).toBe('to-buy');
});

test('undoing "in the house" goes back to being on the list that was sent', async () => {
  await send('leeks-count');
  await say('leeks-count', 'have');
  await say('leeks-count', 'undo-have');
  expect((await line('leeks-count')).state).toBe('sent');
});

test('a meal moved to another day keeps what was bought for it', async () => {
  await say('leeks-count', 'have', [soup]);
  const moved = { ...soupAlone('2031-01-09'), id: soup };
  await client.get('PUT', `/plans/${soup}`, { revision: 1, plan: moved });
  expect((await line('leeks-count', 'from=2031-01-09')).state).toBe('have');
});

test('nothing is kept about a meal that has gone', async () => {
  await send('leeks-count');
  await client.ask('DELETE', `/plans/${lunch}`);
  const about = [{ plan: lunch, line: 'leeks-count', quantity: 1 }];
  expect((await client.ask('POST', '/shopping/sent', { lines: about })).status).toBe(204);
  expect((await say('leeks-count', 'have')).status).toBe(204);
  for (const table of ['plan_shopping', 'plan_shopping_sent']) {
    const { results } = await env.DB.prepare(`SELECT plan_id AS plan FROM ${table}`).all();
    expect(results).toEqual([{ plan: soup }]);
  }
  expect((await client.ask('GET', `/shopping?plan=${lunch}`)).status).toBe(404);
});

test('a meal that no longer works says why, and the others are still listed', async () => {
  const roast = client.github.json<object>('recipes/example-roast.json');
  await client.github.commitElsewhere({
    'recipes/example-roast.json': JSON.stringify({ ...roast, parts: [{ recipe: 'gone' }] }),
  });
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 86_400_000 });
  const { meals, lines } = await list();
  expect(meals[0]?.problems.length).toBeGreaterThan(0);
  expect(meals[0]).toMatchObject({ plan: lunch, total: 0 });
  expect(meals[1]).toMatchObject({ plan: soup, problems: [] });
  expect(lines.flatMap((one) => one.meals.map(({ plan }) => plan))).not.toContain(lunch);
  expect(lines.length).toBeGreaterThan(0);
});

test('a meal says how far it has got, and once it is cooked there is nothing to buy for it', async () => {
  const cookOf = async (id: string) => {
    const { plans } = await client.get<{ plans: ListedPlan[] }>('GET', '/plans');
    return plans.find(({ plan }) => plan.id === id)?.cook;
  };
  expect(await cookOf(lunch)).toBeNull();
  const { id: cook } = await client.get<{ id: string }>('POST', '/cooks', {
    plan: lunch,
    mode: 'home',
  });
  expect(await cookOf(lunch)).toEqual({ id: cook, state: 'cooking' });
  expect((await list()).meals).toHaveLength(2);
  await client.ask('POST', `/cooks/${cook}/finish`);
  expect(await cookOf(lunch)).toEqual({ id: cook, state: 'finished' });
  expect(await cookOf(soup)).toBeNull();
  expect((await list()).meals.map(({ plan }) => plan)).toEqual([soup]);
  expect((await list(`plan=${lunch}`)).meals).toHaveLength(1);
});
