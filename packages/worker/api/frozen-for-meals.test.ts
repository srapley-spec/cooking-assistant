/** Meals keeping what is in the freezer instead of buying it. */
import {
  omit,
  type FreezerContents,
  type PlanTimeline,
  type StoredFrozenThing,
} from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { expectKept } from '../test/contracts.ts';
import { NEXT_DAY, soupAlone, twoMeals, type TwoMeals } from '../test/meals.ts';

const LEEKS = 'leeks-count';
const BAG = '6f1b7c1e-52a4-4d0e-9a53-0c7d7d3b1a11';
const FREEZER = '/private/freezer';
let meals: TwoMeals;
beforeEach(async () => {
  meals = await twoMeals();
});
afterEach(() => vi.useRealTimers());

async function freeze(quantity: number, unit?: string, over: object = {}): Promise<void> {
  const known = { name: 'Leeks', place: 'Shelf', kind: null, frozen: null, bestBefore: null };
  const thing = { id: BAG, ...known, amount: { quantity, unit }, unsure: false, ...over };
  await meals.client.get('POST', FREEZER, { things: [thing] });
}
const frozen = async (): Promise<StoredFrozenThing | undefined> =>
  (await meals.client.get<FreezerContents>('GET', FREEZER)).things[0];
const keep = (plans = [meals.lunch, meals.soup], line = LEEKS) =>
  meals.client.ask('PUT', `/shopping/${line}/frozen`, { plans, thing: BAG });
const leave = (gone: string | null) => meals.client.ask('PUT', `${FREEZER}/${BAG}/gone`, { gone });
const remove = (id: string) => meals.client.ask('DELETE', `/plans/${id}`);
const offered = async () => (await meals.line(LEEKS)).frozen?.text ?? null;

test('what is frozen is offered, and used only when somebody says so', async () => {
  await freeze(6);
  expect(await meals.line(LEEKS)).toMatchObject({
    text: '9 leeks',
    frozen: { thing: BAG, text: 'Leeks, 6', isMeasured: true },
  });
  await expectKept(await keep(), 'shopping-use-frozen', 'ok');
  expect(await meals.line(LEEKS)).toMatchObject({
    ...{ text: '3 leeks', state: 'to-buy', toSend: '3 leeks', frozen: null },
    meals: [
      { state: 'have', needed: 0, fromFreezer: '4.5 leeks' },
      { state: 'to-buy', needed: 3, fromFreezer: '1.5 leeks' },
    ],
  });
  await expectKept(
    await meals.client.ask('GET', '/shopping?from=2031-01-05'),
    'shopping-list-with-frozen',
    'ok',
  );
});

test('it stays in the freezer, which says which meals are keeping it', async () => {
  await freeze(6);
  await keep([meals.soup]);
  expect(await frozen()).toMatchObject({
    amount: { quantity: 6 },
    keptFor: [{ plan: meals.soup, date: NEXT_DAY, quantity: 4.5, unit: null }],
  });
  await expectKept(await meals.client.ask('GET', FREEZER), 'freezer-read-kept', 'ok');
  expect(await offered()).toBe('Leeks, 1.5');
});

test('a meal that keeps more of the same thing has both shares', async () => {
  await freeze(3);
  await keep([meals.soup]);
  expect(await meals.line(LEEKS)).toMatchObject({ meals: [{}, { needed: 1.5 }] });
  const now = await frozen();
  if (!now) throw new Error('the leeks are in the freezer');
  await meals.client.get('PUT', `${FREEZER}/${now.id}`, {
    revision: now.revision,
    thing: { ...omit(now, ['id', 'revision', 'keptFor']), amount: { quantity: 8 } },
  });
  await keep([meals.soup]);
  expect((await frozen())?.keptFor).toMatchObject([{ plan: meals.soup, quantity: 4.5 }]);
  expect(await meals.line(LEEKS)).toMatchObject({ meals: [{}, { state: 'have', needed: 0 }] });
});

test('a bag nobody measured is enough once somebody says it is, and is offered to no other meal', async () => {
  await freeze(1, 'big bag');
  expect((await meals.line(LEEKS)).frozen).toMatchObject({ isMeasured: false });
  await keep([meals.soup]);
  expect(await meals.line(LEEKS)).toMatchObject({
    ...{ text: '4.5 leeks', frozen: null },
    meals: [{ fromFreezer: null }, { state: 'have', fromFreezer: '4.5 leeks' }],
  });
  await expectKept(await keep([meals.lunch]), 'shopping-use-frozen', 'conflict');
});

test('unticking it, or removing the meal, frees it and leaves nothing spare', async () => {
  await freeze(6);
  await keep([meals.soup]);
  await meals.say(LEEKS, 'undo-have', [meals.soup]);
  expect(await offered()).toBe('Leeks, 6');
  await keep([meals.soup]);
  expect((await remove(meals.soup)).status).toBe(204);
  expect(await offered()).toBe('Leeks, 6');
  expect((await meals.list()).spare).toEqual([]);
});

test('a meal still counts on what was taken out to cook, but not on what was thrown away', async () => {
  await freeze(6);
  await keep([meals.soup]);
  const state = async () => (await meals.line(LEEKS)).meals[1]?.state;
  await leave('used');
  expect(await state()).toBe('have');
  await leave('thrown-away');
  expect(await state()).toBe('to-buy');
  await leave(null);
  expect(await state()).toBe('have');
});

test('a meal that is over keeps nothing', async () => {
  await freeze(6);
  await keep([meals.lunch]);
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2031-01-05T22:00:00Z') });
  expect((await frozen())?.keptFor ?? []).toEqual([]);
  expect(await offered()).toBe('Leeks, 6');
});

test('of two people keeping the same thing at once, one is told to load it again', async () => {
  await freeze(5);
  const other = await meals.add(soupAlone(NEXT_DAY));
  const answers = await Promise.all([keep([meals.soup]), keep([other])]);
  expect(answers.map(({ status }) => status).sort()).toEqual([204, 409]);
  expect((await frozen())?.keptFor).toHaveLength(1);
});

test('another kind of the same food is neither offered nor kept', async () => {
  await freeze(6);
  const line = 'gluten-free-leeks-count';
  const change = {
    ...{ recipe: 'example-soup', path: 'ingredients/leeks/item' },
    ...{ value: 'gluten-free leeks', reason: 'Invented' },
  };
  const day = '2031-01-07';
  const safe = await meals.add({ ...soupAlone(day), adaptations: [change] });
  expect(await meals.line(line)).toMatchObject({ item: 'gluten-free leeks', frozen: null });
  expect((await keep([safe], line)).status).toBe(409);
  expect((await frozen())?.keptFor ?? []).toEqual([]);
});

test('what is gone, or is something else, cannot be kept', async () => {
  await freeze(6);
  expect((await keep(undefined, 'stock-ml')).status).toBe(409);
  expect((await keep(['gone'])).status).toBe(404);
  await leave('used');
  expect((await keep()).status).toBe(409);
  expect(await offered()).toBeNull();
});

test('meat a meal is keeping is on its list for the day before, and vegetables are not', async () => {
  const early = async (plan = meals.soup) =>
    (await meals.client.get<PlanTimeline>('GET', `/plans/${plan}/timeline`)).timeline.prep;
  await freeze(6, undefined, { kind: 'fruit-and-vegetables' });
  await keep([meals.soup]);
  expect(await early()).toEqual([]);
  const now = await frozen();
  if (!now) throw new Error('the leeks are in the freezer');
  const thing = { ...omit(now, ['id', 'revision', 'keptFor']), kind: 'meat' };
  await meals.client.get('PUT', `${FREEZER}/${BAG}`, { revision: now.revision, thing });
  const id = `extra/defrost-${BAG}`;
  expect(await early()).toMatchObject([{ id, when: 'day-before', recipeId: null }]);
  const others = (await early(meals.lunch)).map((step) => step.id);
  expect(others).not.toContain(id);
  const marked = await meals.client.ask(
    'POST',
    `/plans/${meals.soup}/steps/${encodeURIComponent(id)}`,
    { mark: 'done' },
  );
  expect(marked.status).toBe(200);
});
