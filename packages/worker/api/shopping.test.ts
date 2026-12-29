/** One shopping list for several meals, against the invented recipes. */
import type { MealsShopping, SavedPlan } from '@cooking-assistant/core';
import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { newPlan, privateClient, type PrivateClient } from '../test/private.ts';

const FIRST_DAY = '2031-01-05';
const NEXT_DAY = '2031-01-06';
const SOUP = 'example-soup';
let client: PrivateClient;
let lunch: string;
let soup: string;

/** The whole invented menu on one day, and one dish of it on its own the day after. */
const mealOn = (date: string, dishes?: string[]) => ({
  ...newPlan,
  date,
  courses: newPlan.courses.slice(0, dishes ? 1 : undefined).map((course) => ({
    ...course,
    serveAt: course.serveAt.replace(newPlan.date, date),
    ...(dishes && { dishes }),
  })),
});
function soupAlone(date = NEXT_DAY) {
  const { v, kitchen, headCount, courses } = mealOn(date, [SOUP]);
  return { v, date, kitchen, headCount, courses };
}
const add = async (plan: object) =>
  (await client.get<SavedPlan>('POST', '/plans', { plan })).plan.id;

beforeEach(async () => {
  client = await privateClient();
  lunch = await add(mealOn(FIRST_DAY));
  soup = await add(soupAlone());
});
afterEach(() => vi.useRealTimers());

const list = (query = `from=${FIRST_DAY}`) =>
  client.get<MealsShopping>('GET', `/shopping?${query}`);
const line = async (id: string, query?: string) => {
  const found = (await list(query)).lines.find((one) => one.id === id);
  if (!found) throw new Error(`${id} is not on the list`);
  return found;
};
const say = (id: string, mark: string, plans = [lunch, soup]) =>
  client.ask('PUT', `/shopping/${id}`, { plans, mark });
/** As a screen does it: everything still to send, at the amount each meal needs now. */
async function send(id: string) {
  const { meals } = await line(id);
  const lines = meals.map(({ plan, quantity }) => ({ plan, line: id, quantity }));
  expect((await client.ask('POST', '/shopping/sent', { lines })).status).toBe(204);
}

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
