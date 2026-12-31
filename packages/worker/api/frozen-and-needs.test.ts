/** Frozen food is held to what whoever is eating cannot have. All of it is invented. */
import type { FreezerContents, Household } from '@cooking-assistant/core';
import { beforeEach, expect, test } from 'vitest';
import { expectKept } from '../test/contracts.ts';
import { NEXT_DAY, soupAlone, twoMeals, type TwoMeals } from '../test/meals.ts';
import { household, withVisitors } from '../test/private.ts';

const LEEKS = 'leeks-count';
const BAG = '6f1b7c1e-52a4-4d0e-9a53-0c7d7d3b1a11';
const FREEZER = '/private/freezer';
let meals: TwoMeals;

async function live(needs: Household['needs'], who: Household = household): Promise<void> {
  const body = { revision: 0, household: { ...who, needs } };
  await meals.client.get('PUT', '/private/people', body);
}
beforeEach(async () => {
  meals = await twoMeals();
  const known = { place: 'Shelf', kind: null, frozen: null, bestBefore: null, unsure: false };
  const thing = { id: BAG, name: 'Leeks', amount: { quantity: 20 }, ...known };
  await meals.client.get('POST', FREEZER, { things: [thing] });
});

const need = (term: string) => ({ id: 'robin-need', who: 'robin', label: 'Need', avoid: [term] });
const use = (plans: string[], checked?: string[]) =>
  meals.client.ask('PUT', `/shopping/${LEEKS}/frozen`, { plans, thing: BAG, checked });
const keptFor = async () =>
  (await meals.client.get<FreezerContents>('GET', FREEZER)).things[0]?.keptFor ?? [];
/** Ash, and others about whom nothing is known. */
const onlyAsh = (id: string, others = 0) =>
  meals.client.get('PUT', `/plans/${id}/coming`, {
    revision: 1,
    coming: { ids: ['ash'], others },
  });
const both = () => [meals.lunch, meals.soup];

test('what nobody has checked says so, and is not used until somebody says they have', async () => {
  await live([need('gluten')]);
  expect((await meals.line(LEEKS)).frozen).toMatchObject({
    thing: BAG,
    checks: [
      {
        term: 'gluten',
        message: 'Nobody has checked Leeks for gluten. Robin can’t have it, so check.',
      },
    ],
  });
  await expectKept(await use(both()), 'shopping-use-frozen-checked', 'conflict');
  expect((await use(both(), ['celery'])).status).toBe(409);
  expect(await keptFor()).toEqual([]);
  await expectKept(await use(both(), ['gluten']), 'shopping-use-frozen-checked', 'ok');
  expect(await keptFor()).toHaveLength(2);
});

test('what its name says it has is not offered, and cannot be used whatever is said', async () => {
  await live([need('leeks')]);
  expect((await meals.line(LEEKS)).frozen).toBeNull();
  expect((await use(both(), ['leeks'])).status).toBe(409);
  expect(await keptFor()).toEqual([]);
});

test('only whoever is coming to the meal counts', async () => {
  await live([need('gluten')]);
  const id = await meals.add(soupAlone('2031-01-07'));
  await onlyAsh(id);
  const { frozen } = await meals.line(LEEKS, `plan=${id}`);
  expect(frozen).toMatchObject({ thing: BAG });
  expect(frozen).not.toHaveProperty('checks');
  expect((await use([id])).status).toBe(204);
  expect((await use([meals.soup])).status).toBe(409);
  expect((await meals.line(LEEKS, `from=${NEXT_DAY}`)).frozen).toHaveProperty('checks');
});

test('with nobody picked, or only how many, whoever usually eats here counts', async () => {
  await live([need('gluten')]);
  const coming = { ids: [], others: 4 };
  await meals.client.get('PUT', `/plans/${meals.soup}/coming`, { revision: 1, coming });
  expect((await meals.line(LEEKS, `plan=${meals.soup}`)).frozen).toHaveProperty('checks');
  expect((await use([meals.soup])).status).toBe(409);
});

test('a visitor nobody picked is not checked for', async () => {
  await live([need('gluten')], withVisitors);
  expect((await meals.line(LEEKS)).frozen).not.toHaveProperty('checks');
  expect((await use(both())).status).toBe(204);
});

test('a meal that gets none of it does not have to be checked for', async () => {
  await live([need('gluten')]);
  // So many are coming that this soup takes all twenty leeks.
  const crowd = await meals.add(soupAlone('2031-01-07'));
  await onlyAsh(crowd, 40);
  expect((await use([crowd, meals.soup])).status).toBe(204);
  expect(await keptFor()).toMatchObject([{ plan: crowd, quantity: 20 }]);
});
