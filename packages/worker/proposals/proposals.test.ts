/** Proposing a change, and a person's yes or no to it. */
import { env } from 'cloudflare:workers';
import type {
  Feedback,
  Proposal,
  Recipe,
  SavedHousehold,
  SavedPlan,
} from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { runJob } from '../assistant/run.ts';
import { cooking, type CookedClient } from '../test/cooked.ts';
import { scriptedModel } from '../test/model.ts';
import { household, newPlan, withVisitors } from '../test/private.ts';
import { propose } from './propose.ts';
import type { FeedbackChange, MealChange, RecipeChange, ValueChange } from './types.ts';

const ROAST = 'recipes/example-roast.json';
const origin = { reason: 'Said aloud.', from: 'voice' as const };

let client: CookedClient;
beforeEach(async () => {
  client = await cooking();
});
afterEach(() => vi.useRealTimers());

const crisp: ValueChange = { recipe: 'example-roast', path: 'steps/crisp/minutes', value: 20 };
const forMeal = (change: Partial<ValueChange> = {}): MealChange => ({
  ...{ kind: 'meal', plan: client.plan },
  ...crisp,
  ...change,
});
const forGood = (change: Partial<ValueChange> = {}): RecipeChange => ({
  kind: 'recipe',
  ...crisp,
  ...change,
});
const said = (change: Partial<FeedbackChange> = {}): FeedbackChange => ({
  ...{ kind: 'feedback', cook: client.cook, by: 'sam', target: null },
  ...{ text: 'Served late.', verdict: 'note' },
  ...change,
});

async function proposed(change: Parameters<typeof propose>[1]): Promise<string> {
  const [stored] = await propose(env, change, origin);
  return stored?.id ?? '';
}
const answer = (id: string, how: 'accept' | 'reject') =>
  client.ask('POST', `/proposals/${id}/${how}`);
const plan = async () => (await client.get<SavedPlan>('GET', `/plans/${client.plan}`)).plan;
const listed = async (filter = '') =>
  (await client.get<{ proposals: Proposal[] }>('GET', `/proposals${filter}`)).proposals;
const roast = () => client.github.json<Recipe>(ROAST);
const minutesOf = ({ steps }: Recipe, id: string) => steps.find((step) => step.id === id)?.minutes;

test('accepting a change to a meal changes that meal and not the recipe', async () => {
  const id = await proposed(forMeal());
  const recipe = client.github.text(ROAST);
  expect((await answer(id, 'accept')).status).toBe(204);
  expect((await plan()).adaptations?.at(-1)).toEqual({ ...crisp, reason: origin.reason });
  expect(client.github.text(ROAST)).toBe(recipe);
  expect(await listed()).toEqual([]);
  expect(await listed(`?plan=${client.plan}`)).toMatchObject([{ id, status: 'accepted' }]);
});

test('accepting a change to a recipe commits it, without the private reason', async () => {
  const id = await proposed(forGood());
  expect((await answer(id, 'accept')).status).toBe(204);
  expect(minutesOf(roast(), 'crisp')).toBe(20);
  expect(client.github.message()).toContain('Change recipe: Example roast bird');
  expect(client.github.message()).not.toContain(origin.reason);
});

test('rejecting changes nothing, and it cannot be accepted afterwards', async () => {
  const id = await proposed(forGood());
  const { head } = client.github;
  expect((await answer(id, 'reject')).status).toBe(204);
  expect((await answer(id, 'accept')).status).toBe(409);
  expect((await answer(id, 'reject')).status).toBe(404);
  expect(client.github.head).toBe(head);
});

test('accepting twice makes the change once', async () => {
  const id = await proposed(forMeal());
  const before = (await plan()).adaptations?.length ?? 0;
  const statuses = [(await answer(id, 'accept')).status, (await answer(id, 'accept')).status];
  expect(statuses).toEqual([204, 409]);
  expect((await plan()).adaptations).toHaveLength(before + 1);
});

test.each([
  ['a meal', () => forMeal()],
  ['a recipe', () => forGood()],
])('a change to %s that has moved on is out of date, and is refused', async (_, change) => {
  const first = await proposed(change());
  const second = await proposed({ ...change(), value: 25 });
  await answer(first, 'accept');
  expect(await listed()).toMatchObject([{ id: second, status: 'out-of-date' }]);
  expect((await answer(second, 'accept')).status).toBe(409);
});

test('a change that would read as no change is refused', async () => {
  const change = { path: 'steps/roast/minutes', value: { max: 130, min: 100 } };
  await expect(proposed(forGood(change))).rejects.toThrow();
  await expect(proposed(forMeal(change))).rejects.toThrow();
  expect(await listed()).toEqual([]);
});

test('when GitHub is down the proposal goes on waiting', async () => {
  const id = await proposed(forGood());
  client.github.isDown = true;
  expect((await answer(id, 'accept')).status).toBe(503);
  client.github.isDown = false;
  expect((await answer(id, 'accept')).status).toBe(204);
});

const PROBE = 'steps/roast/probes/0';
const unsafe: [string, Partial<ValueChange>][] = [
  ['lowers a safe minimum', { path: `${PROBE}/safeMinimum`, value: 60 }],
  ['removes a safe minimum', { path: `${PROBE}/safeMinimum`, value: null }],
  ['puts a target below the safe minimum', { path: `${PROBE}/target`, value: 60 }],
  ['removes the step that checks it', { path: 'steps/roast', value: null }],
  ['ends it at the first probe', { path: 'steps/roast/allProbes', value: null }],
  ['lets a step go ahead of the check', { path: 'steps/crisp/after', value: ['heat'] }],
  ['changes a place that is not there', { path: 'steps/none/minutes', value: 5 }],
  ['makes the recipe invalid', { path: 'steps/crisp/minutes', value: -5 }],
  ['says it suits a diet', { path: 'diet', value: ['vegan'] }],
  ['says another step sears a food', { path: 'steps/crisp/sears', value: ['example-bird'] }],
  ['says it contains nothing', { path: 'contains', value: [] }],
  ['is so already', { recipe: 'example-soup', path: 'steps/simmer/minutes', value: 20 }],
  ['is about no recipe', { recipe: 'none' }],
];
test.each(unsafe)('a change that %s cannot be proposed', async (_, change) => {
  await expect(propose(env, forMeal(change), origin)).rejects.toMatchObject({ code: 'invalid' });
  await expect(propose(env, forGood(change), origin)).rejects.toMatchObject({ code: 'invalid' });
  expect(await listed()).toEqual([]);
});

test.each<[string, string, unknown, boolean]>([
  ['its words', 'text', 'Take it out of the fridge.', false],
  ['its time', 'minutes', 0.1, false],
  ['what it waits for', 'after', [], true],
])('of a step that sears food, an assistant changing %s is judged', async (_, field, value, ok) => {
  const soup = client.github.json<Recipe>('recipes/example-soup.json');
  const steps = soup.steps.map((step) =>
    step.id === 'simmer' ? { ...step, sears: ['example-whole-joint'] } : step,
  );
  await client.github.commitElsewhere({
    'recipes/example-soup.json': JSON.stringify({ ...soup, steps }),
  });
  await env.DB.prepare('DELETE FROM data_head').run();
  const change = forGood({ recipe: 'example-soup', path: `steps/simmer/${field}`, value });
  if (ok) await expect(propose(env, change, origin)).resolves.toBeDefined();
  else await expect(propose(env, change, origin)).rejects.toMatchObject({ code: 'invalid' });
});

/** Puts a probe in the soup that relies on the food table alone, as its author may. */
async function probeSoup(minimum: number) {
  const soup = client.github.json<Recipe>('recipes/example-soup.json');
  const probes = [{ place: 'middle', food: 'example-bird', target: 80 }];
  const steps = soup.steps.map((step) =>
    step.id === 'simmer' ? { ...step, kind: 'probe', probes } : step,
  );
  const table = client.github.json<{ v: 1; foods: Record<string, object> }>(
    'config/food-safety.json',
  );
  const bird = { ...table.foods['example-bird'], minimum };
  await client.github.commitElsewhere({
    'recipes/example-soup.json': JSON.stringify({ ...soup, steps }),
    'config/food-safety.json': JSON.stringify({ ...table, foods: { 'example-bird': bird } }),
  });
  await env.DB.prepare('DELETE FROM data_head').run();
}
const cooler = { recipe: 'example-soup', path: 'steps/simmer/probes/0/target', value: 72 };

test('a target below what the food table says cannot be proposed', async () => {
  await probeSoup(75);
  for (const change of [forGood(cooler), forMeal(cooler)]) {
    await expect(propose(env, change, origin)).rejects.toMatchObject({ code: 'invalid' });
  }
});

test('a target the food table no longer allows cannot be accepted', async () => {
  await probeSoup(70);
  const ids = [await proposed(forGood(cooler)), await proposed(forMeal(cooler))];
  await probeSoup(75);
  for (const id of ids) {
    const response = await answer(id, 'accept');
    expect(response.status).toBe(422);
    expect(await response.text()).toContain('75');
  }
});

test('a change that would harm somebody who is eating is refused, without saying who', async () => {
  await client.get('PUT', '/private/people', { revision: 0, household });
  await client.get('PUT', `/plans/${client.plan}/coming`, {
    revision: 1,
    coming: { ids: ['robin'], others: 0 },
  });
  const celery = {
    path: 'ingredients/celery',
    value: { id: 'celery', item: 'celery', quantity: 1 },
  };
  const refusal = propose(env, forMeal(celery), origin);
  await expect(refusal).rejects.toMatchObject({ code: 'invalid' });
  const { details } = (await refusal.catch((thrown: unknown) => thrown)) as { details: object };
  expect(JSON.stringify(details)).toContain('celery');
  expect(JSON.stringify(details)).not.toMatch(/robin/i);
});

test('with nobody picked, a change is held to whoever usually eats here and to no visitor', async () => {
  const celery = {
    path: 'ingredients/celery',
    value: { id: 'celery', item: 'celery', quantity: 1 },
  };
  const change = () => propose(env, forMeal(celery), origin);
  await client.get('PUT', '/private/people', { revision: 0, household });
  await expect(change()).rejects.toMatchObject({ code: 'invalid' });
  const coming = { ids: [], others: 4 };
  await client.get('PUT', `/plans/${client.plan}/coming`, { revision: 1, coming });
  await expect(change()).rejects.toMatchObject({ code: 'invalid' });
  await client.get('PUT', '/private/people', { revision: 1, household: withVisitors });
  await expect(change()).resolves.toHaveLength(1);
});

test('a new ingredient for somebody who needs it checked is allowed, unless it has gluten', async () => {
  const needs = [{ id: 'need', who: 'robin', label: 'Need', diet: ['gluten-free'] }];
  await client.get('PUT', '/private/people', { revision: 0, household: { ...household, needs } });
  await client.get('PUT', `/plans/${client.plan}/coming`, {
    revision: 1,
    coming: { ids: ['robin'], others: 0 },
  });
  await client.github.commitElsewhere({
    [ROAST]: JSON.stringify({ ...roast(), checkedFree: ['gluten'] }),
  });
  await env.DB.prepare('DELETE FROM data_head').run();
  const adding = (item: string) =>
    propose(env, forMeal({ path: 'ingredients/new', value: { id: 'new', item } }), origin);
  await expect(adding('parsley')).resolves.toHaveLength(1);
  await expect(adding('plain flour')).rejects.toMatchObject({ code: 'invalid' });
});

test('feedback said aloud waits, then is kept as said', async () => {
  const target = { level: 'recipe', id: 'example-soup' } as const;
  const ids = [
    await proposed(said()),
    await proposed(said({ target, text: 'Just right.', verdict: 'keep' })),
  ];
  expect((await listed()).map(({ title, from }) => [title, from])).toEqual([
    ['Note: the whole meal', 'voice'],
    ['Keep: Example soup', 'voice'],
  ]);
  for (const id of ids) await answer(id, 'accept');
  const { feedback } = await client.get<{ feedback: Feedback[] }>('GET', '/feedback');
  expect(feedback.map(({ text, target: about }) => [text, about])).toEqual(
    expect.arrayContaining([
      ['Served late.', null],
      ['Just right.', target],
    ]),
  );
});

test('feedback about something not cooked, or no cook, cannot be proposed', async () => {
  const target = { level: 'recipe', id: 'none' } as const;
  await expect(proposed(said({ target }))).rejects.toMatchObject({ code: 'invalid' });
  await expect(proposed(said({ cook: 'none' }))).rejects.toMatchObject({ code: 'not-found' });
});

test('an accepted preference replaces what was said before about the same thing', async () => {
  await client.get('PUT', '/private/people', { revision: 0, household });
  const preferences = [{ who: 'group-1', kind: 'vegetable-doneness', option: 'crunchy' }];
  const asked = { job: 'preference', text: 'The walkers like them crunchy now.' } as const;
  await runJob(env, scriptedModel({ preferences }), asked, 'sam');
  const [waiting] = await listed();
  expect((await answer(waiting?.id ?? '', 'accept')).status).toBe(204);
  const saved = await client.get<SavedHousehold>('GET', '/private/people');
  const theirs = saved.household?.preferences.filter(({ who }) => who === 'hill-walkers');
  expect(theirs).toMatchObject([{ kind: 'vegetable-doneness', option: 'crunchy' }]);
  expect(saved.household?.preferences).toHaveLength(household.preferences.length);
});

test('a proposal about a deleted meal is out of date', async () => {
  const other = await client.get<SavedPlan>('POST', '/plans', { plan: newPlan });
  const id = await proposed({ ...forMeal(), plan: other.plan.id });
  await client.ask('DELETE', `/plans/${other.plan.id}`);
  expect(await listed()).toMatchObject([{ id, status: 'out-of-date' }]);
  expect((await answer(id, 'accept')).status).toBe(404);
});

test('a made-up proposal cannot be accepted, but can be put away', async () => {
  const context = { plan: client.plan };
  await client.get('POST', '/assistant', { job: 'adjust', text: 'Crisper.', context });
  const [example] = await listed();
  expect(example).toMatchObject({ example: true });
  expect((await answer(example?.id ?? '', 'accept')).status).toBe(409);
  expect((await answer(example?.id ?? '', 'reject')).status).toBe(204);
});
