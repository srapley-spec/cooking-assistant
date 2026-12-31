/** Making up a recipe: what the model is told, what is refused, and what a person is asked to check. */
import { env } from 'cloudflare:workers';
import type { Coming, Draft, Household, Recipe } from '@cooking-assistant/core';
import { beforeEach, expect, test, vi } from 'vitest';
import { recipes } from '../../../tests/fixtures/index.ts';
import { library } from '../data/library.ts';
import { judgeRecipeChange } from '../proposals/judge.ts';
import { scriptedModel, toldTo, type ScriptedModel } from '../test/model.ts';
import {
  allCooked,
  household,
  notCooked,
  privateClient,
  withVisitors,
  type PrivateClient,
} from '../test/private.ts';
import { runJob } from './run.ts';

let client: PrivateClient;
beforeEach(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  client = await privateClient();
  await allCooked();
});

const { 'example-soup': written = {} as Recipe, 'example-butter': butter = {} as Recipe } = recipes;
const bake: Recipe = {
  ...written,
  id: 'new-bake',
  name: 'New bake',
  contains: [],
  diet: ['vegetarian'],
};
const withStep = (change: object): Recipe => ({
  ...bake,
  steps: bake.steps.map((step) => (step.id === 'simmer' ? { ...step, ...change } : step)),
});
const probed = (probe: object) =>
  withStep({ kind: 'probe', probes: [{ place: 'middle', ...probe }] });
const answerWith = (recipe: object, more: object = {}) => ({
  ...{ recipe, parts: [], flags: [], foodsUsed: [] },
  ...more,
});

const invent = (model: ScriptedModel, coming?: Coming, text = 'A bake for four.') =>
  runJob(env, model, { job: 'invent', text, context: { coming } }, 'sam');
const addPeople = (change: Partial<Household> = {}) =>
  client.get('PUT', '/private/people', { revision: 0, household: { ...household, ...change } });
async function invented(answer: object, coming?: Coming): Promise<Draft> {
  const { draft } = await invent(scriptedModel(answer), coming);
  return client.get('GET', `/drafts/${draft?.id}`);
}
async function refusal(recipe: object, coming?: Coming) {
  const model = scriptedModel(answerWith(recipe), answerWith(recipe));
  await expect(invent(model, coming)).rejects.toMatchObject({ code: 'unavailable' });
  return (
    toldTo(model, 1)
      .lastAnswerWasRefusedBecause?.map(({ message }) => message)
      .join() ?? ''
  );
}
const saved = (id: string) => client.github.json<Recipe>(`recipes/${id}.json`);
const confirm = ({ id }: Draft, recipe: object, parts: object[] = []) =>
  client.ask('POST', `/drafts/${id}/confirm`, { recipe, parts });

test('a new recipe is a draft that says where it is from and that nobody has cooked it', async () => {
  const said = { ...bake, source: { title: 'A famous book', url: 'https://book.example.test' } };
  const draft = await invented(answerWith(said));
  expect(draft.recipe.untested).toBe(true);
  expect(draft.recipe.source).toEqual({
    title: 'Made up by Claude',
    captured: expect.any(String) as string,
  });
  expect(draft.source).toEqual({ text: 'A bake for four.' });
  expect(client.github.files()).not.toHaveProperty(['recipes/new-bake.json']);
});

test('it is saved as untested whatever the screen sends, its new parts too', async () => {
  const part = { ...butter, id: 'new-butter', contains: [], diet: ['vegetarian'] };
  const dish = { ...bake, parts: [{ recipe: 'new-butter' }] };
  const draft = await invented(answerWith(dish, { parts: [part] }));
  expect((await confirm(draft, dish, [part])).status).toBe(201);
  expect(await notCooked(client)).toEqual(['new-bake', 'new-butter']);
  expect([saved('new-bake'), saved('new-butter')]).toEqual([dish, part]);
});

test('a recipe read from somewhere is never untested, even if the model says so', async () => {
  const model = scriptedModel(answerWith({ ...bake, untested: true }));
  const { draft } = await runJob(env, model, { job: 'capture', text: 'Bake.', context: {} }, 'sam');
  const { recipe } = await client.get<Draft>('GET', `/drafts/${draft?.id}`);
  expect(recipe).not.toHaveProperty('untested');
});

test('one that was only just made up cannot be saved as cooked already', async () => {
  const draft = await invented(answerWith(bake));
  await client.ask('POST', `/drafts/${draft.id}/confirm`, { recipe: bake, cooked: true });
  expect(await notCooked(client)).toEqual(['new-bake']);
});

test('a recipe read from somewhere is saved as not cooked yet, unless they cook it already', async () => {
  const save = async (id: string, cooked?: boolean) => {
    const model = scriptedModel(answerWith({ ...bake, id }));
    const { draft } = await runJob(
      env,
      model,
      { job: 'capture', text: 'Bake.', context: {} },
      'sam',
    );
    const recipe = { ...bake, id, name: id };
    await client.ask('POST', `/drafts/${draft?.id}/confirm`, { recipe, cooked });
  };
  await save('found-bake');
  await save('old-bake', true);
  expect(await notCooked(client)).toEqual(['found-bake']);
});

test('saying it has been cooked takes the mark off it and its parts, and is not public', async () => {
  const part = { ...butter, id: 'new-butter' };
  const dish = { ...bake, parts: [{ recipe: 'new-butter' }] };
  await confirm(await invented(answerWith(dish, { parts: [part] })), dish, [part]);
  expect(await notCooked(client)).toEqual(['new-bake', 'new-butter']);
  const { head } = client.github;
  expect((await client.ask('POST', '/recipes/new-bake/cooked')).status).toBe(204);
  expect(await notCooked(client)).toEqual([]);
  expect(client.github.head).toBe(head);
});

test('the model hears what nobody can have, and never whose need it is', async () => {
  await addPeople();
  const model = scriptedModel(answerWith(bake));
  await invent(model, { ids: ['robin'], others: 2 });
  const { facts } = toldTo(model);
  expect(facts).toMatchObject({ mustAvoid: ['celery'], mustSuit: [], eating: 3 });
  expect(model.asked[0]?.input).not.toMatch(/robin/i);
});

test('with nobody chosen, it is for whoever usually eats here, and a visitor does not count', async () => {
  const factsFor = async (coming?: Coming) => {
    const model = scriptedModel(answerWith({ ...bake, contains: ['celery'], diet: [] }));
    await invent(model, coming);
    return toldTo(model).facts;
  };
  await addPeople(withVisitors);
  expect(await factsFor()).toMatchObject({ mustAvoid: [], mustSuit: [], eating: 2 });
  const people = withVisitors.people.map((one) => (one.id === 'kit' ? { ...one, heart: {} } : one));
  const revision = 1;
  const saved = { revision, household: { ...withVisitors, people } };
  await client.get('PUT', '/private/people', saved);
  const model = scriptedModel(answerWith(bake));
  await invent(model);
  expect(toldTo(model).facts).toMatchObject({
    ...{ mustAvoid: [], mustSuit: ['vegetarian'], eating: 3 },
  });
});

const celery = { id: 'celery', item: 'celery', quantity: 2 };
test.each([
  ['declares', { ...bake, contains: ['celery'] }, 'it contains'],
  ['uses', { ...bake, ingredients: [...bake.ingredients, celery] }, 'an ingredient'],
  ['does not say whether it has', { ...bake, contains: undefined }, 'has to list'],
])('a recipe that %s what somebody cannot have is refused', async (_, recipe, says) => {
  await addPeople();
  const message = await refusal(JSON.parse(JSON.stringify(recipe)) as object);
  expect(message).toContain(says);
  expect(message).toContain('celery');
  expect(message).not.toMatch(/robin/i);
});

test('a recipe that does not suit a diet is refused, and only if they are eating', async () => {
  await addPeople();
  const meaty = { ...bake, diet: [] };
  expect(await refusal(meaty)).toContain('vegetarian');
  const { recipe } = await invented(answerWith(meaty), { ids: ['robin'], others: 0 });
  expect(recipe.id).toBe('new-bake');
});

test('a part there was already is checked for what somebody cannot have', async () => {
  await addPeople({ needs: [{ id: 'n', who: 'ash', label: 'No butter', avoid: ['butter'] }] });
  expect(await refusal({ ...bake, parts: [{ recipe: 'example-butter' }] })).toContain('butter');
});

test.each([{ avoid: ['gluten'] }, { diet: ['gluten-free'] }])(
  'for %j a new recipe has to claim it, and is still not checked',
  async (need) => {
    await addPeople({ needs: [{ id: 'n', who: 'ash', label: 'Need', ...need }] });
    expect(await refusal(bake)).toContain('list that in diet');
    const claimed = { ...bake, diet: ['gluten-free'] };
    const flour = { id: 'flour', item: 'plain flour', quantity: 2 };
    const floury = { ...claimed, ingredients: [...bake.ingredients, flour] };
    expect(await refusal(floury)).toContain('it contains');
    const { recipe } = await invented(answerWith({ ...claimed, checkedFree: ['gluten'] }));
    expect(recipe.diet).toEqual(['gluten-free']);
    expect(recipe).not.toHaveProperty('checkedFree');
  },
);

test('somebody nobody has listed is refused before the model is asked', async () => {
  await addPeople();
  const model = scriptedModel();
  const asked = invent(model, { ids: ['nobody'], others: 0 });
  await expect(asked).rejects.toMatchObject({ code: 'invalid' });
  expect(model.asked).toHaveLength(0);
});

test('what it was made to leave out is said on the draft and not in the recipe', async () => {
  await addPeople();
  const { flags, recipe } = await invented(answerWith(bake));
  expect(flags[0]?.text).toContain('Made to be: no celery, vegetarian.');
  expect(JSON.stringify(recipe)).not.toContain('celery');
});

test('a name from People in the recipe is pointed out, because saved recipes are public', async () => {
  await addPeople();
  const { flags } = await invented(answerWith({ ...bake, name: 'Robin’s bake' }));
  expect(flags).toContainEqual({
    path: 'name',
    text: expect.stringContaining('public') as string,
  });
});

test.each([
  ['below the food’s minimum', { food: 'example-bird', target: 60 }, 'below the safe minimum'],
  ['with a limit of its own', { food: 'example-bird', target: 75, safeMinimum: 72 }, 'leave this'],
  ['with only a limit of its own', { target: 60, safeMinimum: 55 }, 'leave this'],
  ['with nothing to say it is safe', { target: 60 }, 'food'],
])('a temperature %s is refused', async (_, probe, says) => {
  expect(await refusal(probed(probe))).toContain(says);
});

test('a food nothing checks the temperature of is pointed out, and one that is checked is not', async () => {
  const foodsUsed = ['example-bird', 'example-whole-joint'];
  const { flags } = await invented(answerWith(bake, { foodsUsed }));
  expect(flags).toEqual([{ path: 'steps', text: expect.stringContaining('70°C') as string }]);
  const checked = probed({ food: 'example-bird', target: 75 });
  expect((await invented(answerWith(checked, { foodsUsed }))).flags).toEqual([]);
});

const chicken = {
  ...bake,
  diet: [],
  ingredients: [...bake.ingredients, { id: 'chicken', item: 'chicken thighs', quantity: 8 }],
};
test('meat the model did not list is asked about, whatever else was checked', async () => {
  const { flags } = await invented(answerWith(chicken));
  expect(flags).toEqual([{ path: 'steps', text: expect.stringContaining('No step') as string }]);
  const { steps } = probed({ food: 'example-bird', target: 75 });
  const checked = await invented(answerWith({ ...chicken, steps }));
  expect(checked.flags.map(({ text }) => text)).toEqual([
    'The only food whose temperature is checked is: Example bird. Look for any other meat or fish in it.',
  ]);
});

test('a part with meat in it is asked about, even if the dish says it has none', async () => {
  const part = { ...chicken, id: 'new-part' };
  const dish = { ...bake, parts: [{ recipe: 'new-part' }] };
  const { flags } = await invented(answerWith(dish, { parts: [part] }));
  expect(flags.map(({ text }) => text).join()).toContain('No step');
});

test.each([
  ['Cook until the middle is 60°C.', true],
  ['Cook it to 60 degrees.', true],
  ['Cook until the middle is 140°F.', true],
  ['Cook it to 140 degrees Fahrenheit.', true],
  ['Heat the oven to 200°C.', false],
  ['Use 2 forks.', false],
  ['Cut it into 60 cubes.', false],
])('a step that says "%s" is flagged: %s', async (text, isFlagged) => {
  const { flags } = await invented(answerWith(withStep({ detail: [text] })));
  expect(flags.map(({ path }) => path)).toEqual(isFlagged ? ['steps/simmer'] : []);
});

test('the food safety table reaches the model as it is', async () => {
  const model = scriptedModel(answerWith(bake));
  await invent(model);
  expect(toldTo(model).facts['foods']).toMatchObject({ 'example-bird': { minimum: 70 } });
});

test('an assistant cannot propose that a recipe has been cooked', async () => {
  const draft = await invented(answerWith(bake));
  await confirm(draft, bake);
  const change = { recipe: 'new-bake', path: 'untested', value: null };
  expect(judgeRecipeChange(change, await library(env)).ok).toBe(false);
});

test('it suggests where to file it from the lists there are, and adds nothing to them', async () => {
  const { typeOfMeal: [listed = ''] = [] } = written;
  const said = { ...bake, typeOfMeal: [listed, 'A made-up kind of meal'] };
  expect((await invented(answerWith(said))).recipe.typeOfMeal).toEqual([listed]);
});
