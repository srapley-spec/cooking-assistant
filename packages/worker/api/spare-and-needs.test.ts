/** Spare food is held to what whoever is eating cannot have. All of it is invented. */
import type { Household } from '@cooking-assistant/core';
import { beforeEach, expect, test } from 'vitest';
import { expectKept } from '../test/contracts.ts';
import { NEXT_DAY, soupAlone, twoMeals, type TwoMeals } from '../test/meals.ts';
import { household } from '../test/private.ts';

const LEEKS = 'leeks-count';
let meals: TwoMeals;

/** The leeks bought for the first meal are spare, and the second still needs some. */
beforeEach(async () => {
  meals = await twoMeals();
  await meals.say(LEEKS, 'have', [meals.lunch]);
  await meals.client.ask('DELETE', `/plans/${meals.lunch}`);
});

async function live(avoid: string): Promise<void> {
  const needs: Household['needs'] = [
    { id: 'robin-need', who: 'robin', label: 'Need', avoid: [avoid] },
  ];
  const body = { revision: 0, household: { ...household, needs } };
  await meals.client.get('PUT', '/private/people', body);
}
const use = (plan: string, checked?: string[]) =>
  meals.client.ask('PUT', `/shopping/${LEEKS}`, { plans: [plan], mark: 'use-spare', checked });
const spare = async () => (await meals.list()).spare.map(({ text }) => text);

test('what nobody has checked says so, and is not used until somebody says they have', async () => {
  await live('gluten');
  expect(await meals.line(LEEKS)).toMatchObject({
    spare: '4.5 leeks',
    spareChecks: [
      {
        term: 'gluten',
        message: 'Nobody has checked leeks for gluten. Robin can’t have it, so check.',
      },
    ],
  });
  await expectKept(await use(meals.soup), 'shopping-use-spare-checked', 'conflict');
  expect((await use(meals.soup, ['celery'])).status).toBe(409);
  expect(await spare()).toEqual(['4.5 leeks']);
  await expectKept(await use(meals.soup, ['gluten']), 'shopping-use-spare-checked', 'ok');
  expect(await spare()).toEqual([]);
  expect((await meals.line(LEEKS)).state).toBe('have');
});

test('what its name says it has is not offered, and cannot be used whatever is said', async () => {
  await live('leeks');
  expect((await meals.line(LEEKS)).spare).toBeNull();
  expect((await use(meals.soup, ['leeks'])).status).toBe(409);
  expect(await spare()).toEqual(['4.5 leeks']);
});

test('only whoever is coming to the meal counts', async () => {
  await live('gluten');
  const id = await meals.add(soupAlone(NEXT_DAY));
  const coming = { ids: ['ash'], others: 0 };
  await meals.client.get('PUT', `/plans/${id}/coming`, { revision: 1, coming });
  expect(await meals.line(LEEKS, `plan=${id}`)).not.toHaveProperty('spareChecks');
  expect((await use(meals.soup)).status).toBe(409);
  expect((await use(id)).status).toBe(204);
});
