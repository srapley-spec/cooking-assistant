/** Food in the house that no meal needs any more, and later meals using it. */
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { NEXT_DAY, soupAlone, twoMeals, type TwoMeals } from '../test/meals.ts';
import { newPlan } from '../test/private.ts';

const LEEKS = 'leeks-count';
let meals: TwoMeals;
beforeEach(async () => {
  meals = await twoMeals();
});
afterEach(() => vi.useRealTimers());

const spare = async () => (await meals.list()).spare.map(({ text }) => text);
const remove = (id: string) => meals.client.ask('DELETE', `/plans/${id}`);
const cookFor = (id: string, headCount: number) =>
  meals.client.get('PUT', `/plans/${id}`, {
    revision: 1,
    plan: { ...soupAlone(), id, headCount },
  });

test('removing a meal keeps what was in the house for it, and only that', async () => {
  await meals.say(LEEKS, 'have', [meals.soup]);
  await meals.send('stock-ml');
  expect((await remove(meals.soup)).status).toBe(204);
  expect(await spare()).toEqual(['4.5 leeks']);
  expect(await meals.line(LEEKS)).toMatchObject({ state: 'to-buy', spare: '4.5 leeks' });
});

test('food from two removed meals adds up', async () => {
  await meals.say(LEEKS, 'have');
  await meals.say('salt-some', 'have', [meals.lunch]);
  await remove(meals.soup);
  await remove(meals.lunch);
  expect(await spare()).toEqual(['9 leeks', 'salt']);
});

test('a meal removed by two people at once leaves its food once', async () => {
  await meals.say(LEEKS, 'have', [meals.soup]);
  await Promise.all([remove(meals.soup), remove(meals.soup)]);
  expect(await spare()).toEqual(['4.5 leeks']);
});

test('a meal already eaten leaves nothing', async () => {
  await meals.say(LEEKS, 'have', [meals.soup]);
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2031-01-07T12:00:00Z') });
  await remove(meals.soup);
  expect(await spare()).toEqual([]);
});

test('a meal uses spare food only when somebody says so, and buys the rest', async () => {
  await meals.say(LEEKS, 'have', [meals.lunch]);
  await remove(meals.lunch);
  await cookFor(meals.soup, newPlan.headCount * 2);
  expect(await meals.line(LEEKS)).toMatchObject({ text: '9 leeks', toSend: '9 leeks' });
  expect((await meals.say(LEEKS, 'use-spare', [meals.soup])).status).toBe(204);
  expect(await meals.line(LEEKS)).toMatchObject({
    text: '4.5 leeks',
    state: 'to-buy',
    toSend: '4.5 leeks',
    spare: null,
    meals: [{ quantity: 9, needed: 4.5, fromSpare: '4.5 leeks' }],
  });
  expect(await spare()).toEqual([]);
  await meals.send(LEEKS);
  expect((await meals.line(LEEKS)).state).toBe('sent');
});

test('what one meal does not need stays spare, and is given back if it is not there', async () => {
  await cookFor(meals.soup, newPlan.headCount * 2);
  await meals.say(LEEKS, 'have', [meals.soup]);
  await remove(meals.soup);
  await meals.say(LEEKS, 'use-spare', [meals.lunch]);
  expect(await meals.line(LEEKS)).toMatchObject({ state: 'have' });
  expect(await spare()).toEqual(['4.5 leeks']);
  const own = await meals.client.get<{ lines: { id: string; have: boolean }[] }>(
    'GET',
    `/plans/${meals.lunch}/shopping`,
  );
  expect(own.lines.find(({ id }) => id === LEEKS)?.have).toBe(true);
  await meals.say(LEEKS, 'undo-have', [meals.lunch]);
  await meals.say(LEEKS, 'undo-have', [meals.lunch]);
  expect(await spare()).toEqual(['9 leeks']);
  expect((await meals.line(LEEKS)).state).toBe('to-buy');
});

test('two people using the same spare food at once share it out once', async () => {
  const other = await meals.add(soupAlone(NEXT_DAY));
  await meals.say(LEEKS, 'have', [meals.lunch]);
  await remove(meals.lunch);
  const answers = await Promise.all(
    [meals.soup, other].map((plan) => meals.say(LEEKS, 'use-spare', [plan])),
  );
  expect(answers.map(({ status }) => status).sort()).toEqual([204, 409]);
  const states = (await meals.line(LEEKS)).meals.map(({ state }) => state);
  expect(states.sort()).toEqual(['have', 'to-buy']);
  expect(await spare()).toEqual([]);
});

test('of two people taking a part of the same spare food at once, one is told to load it again', async () => {
  const later = [await meals.add(soupAlone(NEXT_DAY)), await meals.add(soupAlone(NEXT_DAY))];
  await meals.say(LEEKS, 'have');
  await remove(meals.lunch);
  await remove(meals.soup);
  expect(await spare()).toEqual(['9 leeks']);
  const answers = await Promise.all(later.map((plan) => meals.say(LEEKS, 'use-spare', [plan])));
  expect(answers.map(({ status }) => status).sort()).toEqual([204, 409]);
  const states = (await meals.line(LEEKS)).meals.map(({ state }) => state);
  expect(states.sort()).toEqual(['have', 'to-buy']);
  expect(await spare()).toEqual(['4.5 leeks']);
});

test('spare food can be cleared, and what is not there cannot be used', async () => {
  await meals.say(LEEKS, 'have', [meals.soup]);
  await remove(meals.soup);
  expect((await meals.client.ask('DELETE', `/shopping/spare/${LEEKS}`)).status).toBe(204);
  expect(await spare()).toEqual([]);
  expect((await meals.say(LEEKS, 'use-spare', [meals.lunch])).status).toBe(409);
});

test('a meal that used spare food and is removed leaves it spare again', async () => {
  await meals.say(LEEKS, 'have', [meals.lunch]);
  await remove(meals.lunch);
  await cookFor(meals.soup, newPlan.headCount * 2);
  await meals.say(LEEKS, 'use-spare', [meals.soup]);
  await remove(meals.soup);
  expect(await spare()).toEqual(['4.5 leeks']);
});
