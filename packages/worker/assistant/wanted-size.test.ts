/** How much a person said a new recipe should make is what is written, whatever the model says. */
import { env } from 'cloudflare:workers';
import type { Draft, HowMuchWanted, Recipe } from '@cooking-assistant/core';
import { beforeEach, expect, test, vi } from 'vitest';
import { recipes } from '../../../tests/fixtures/index.ts';
import { addDraft } from '../store/drafts.ts';
import { answering, ask, change, cookies, swap } from '../test/drafts.ts';
import { scriptedModel, toldTo, type ScriptedModel } from '../test/model.ts';
import { household, privateClient, type PrivateClient } from '../test/private.ts';
import { runJob } from './run.ts';

let client: PrivateClient;
beforeEach(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  client = await privateClient();
});

const { 'example-soup': soup = {} as Recipe } = recipes;
const bake: Recipe = { ...soup, id: 'new-bake', contains: [], diet: ['vegetarian'] };
const leekBake: Recipe = {
  ...bake,
  ...{ keyIngredient: 'leeks', fixedAmounts: true },
  ingredients: bake.ingredients.map((one) => (one.id === 'leeks' ? { ...one, quantity: 5 } : one)),
};
const answerWith = (recipe: Recipe) => ({ recipe, parts: [], flags: [], foodsUsed: [] });
const read = (id: string) => client.get<Draft>('GET', `/drafts/${id}`);
const fiveLeeks: HowMuchWanted = { by: 'ingredient', item: 'leeks', quantity: 5 };

async function written(model: ScriptedModel, howMuch: HowMuchWanted): Promise<Draft> {
  const asked = { job: 'invent' as const, text: 'A bake.', context: { howMuch } };
  const { draft } = await runJob(env, model, asked, 'sam');
  return client.get('GET', `/drafts/${draft?.id}`);
}

test('a recipe that does not use what the person has is sent back until it does', async () => {
  const model = scriptedModel(answerWith(bake), answerWith(leekBake));
  const draft = await written(model, fiveLeeks);
  expect(toldTo(model, 1).lastAnswerWasRefusedBecause?.map(({ path }) => path)).toEqual([
    'recipe/keyIngredient',
    'recipe/fixedAmounts',
  ]);
  // It is kept with the draft, for whoever talks it over next.
  expect(draft).toMatchObject({ howMuch: fiveLeeks, recipe: { keyIngredient: 'leeks' } });
});

test('one that never does is not put in front of anybody', async () => {
  const model = scriptedModel(answerWith(bake), answerWith(bake));
  await expect(written(model, fiveLeeks)).rejects.toMatchObject({ code: 'unavailable' });
});

test('a recipe made for so many people serves that many', async () => {
  const model = scriptedModel(answerWith(bake), answerWith({ ...bake, serves: 2 }));
  const draft = await written(model, { by: 'people', people: 2 });
  expect(draft.recipe.serves).toBe(2);
  expect(toldTo(model, 0).facts).toMatchObject({ howMuch: { by: 'people', people: 2 } });
});

const LESS = 'I only have 50 g.';

/** Cookies asked for from 75 g of chips, as a draft. */
async function fromChips() {
  const howMuch: HowMuchWanted = { by: 'ingredient', item: 'chips', quantity: 75, unit: 'g' };
  const recipe: Recipe = { ...cookies, keyIngredient: 'chips', fixedAmounts: true };
  const made = { recipe, parts: [], flags: [], source: { text: 'Cookies.', images: [] }, howMuch };
  const id = await addDraft(env, { ...made, isExample: false });
  return { id, howMuch };
}
/** What the model is told when the draft is talked over as it now stands. */
async function told(id: string, changes: object[], text?: string) {
  const model = answering(...changes);
  const { recipe } = await read(id);
  await ask(model, id, { recipe, ...(text && { text }) });
  return toldTo(model).facts;
}

test('how much it was asked to make is told each time, and stays with the draft', async () => {
  const { id, howMuch } = await fromChips();
  expect(await told(id, swap)).toMatchObject({ howMuch });
  expect(await told(id, [change('steps/shape/text', 'Shape into 8 balls.')])).toMatchObject({
    howMuch,
  });
  expect((await read(id)).howMuch).toEqual(howMuch);
});

test('once the amount is changed the old one is not told again, until that is put back', async () => {
  const { id, howMuch } = await fromChips();
  await told(id, [change('ingredients/chips/quantity', 50)], LESS);
  const shaped = change('steps/shape/text', 'Shape into 8 balls.');
  expect(await told(id, [shaped])).not.toHaveProperty('howMuch');
  expect((await read(id)).recipe.ingredients[0]).toMatchObject({ quantity: 50 });

  const { id: other } = await fromChips();
  await told(other, [change('ingredients/chips/quantity', 50)], LESS);
  expect((await client.ask('POST', `/drafts/${other}/put-back`)).status).toBe(204);
  expect(await told(other, [shaped])).toMatchObject({ howMuch });
});

test('a new recipe keeps both how much it should make and who it is for', async () => {
  const people = { revision: 0, household: { ...household, needs: [] } };
  await client.get('PUT', '/private/people', people);
  const coming = { ids: [], others: 2 };
  const howMuch: HowMuchWanted = { by: 'people', people: 2 };
  const model = scriptedModel(answerWith({ ...bake, serves: 2 }));
  const asked = { job: 'invent' as const, text: 'A bake.', context: { howMuch, coming } };
  const { draft } = await runJob(env, model, asked, 'sam');
  expect(await read(draft?.id ?? '')).toMatchObject({ howMuch, eating: coming });
});

test('a name in what they have is hidden from the model', async () => {
  await client.get('PUT', '/private/people', { revision: 0, household });
  const [somebody] = household.people;
  const name = somebody?.name ?? '';
  const model = scriptedModel(answerWith(leekBake));
  await written(model, { by: 'ingredient', item: `${name}’s leeks`, quantity: 5 });
  const { howMuch } = toldTo(model, 0).facts as { howMuch: { item: string } };
  expect(howMuch.item).toContain('leeks');
  expect(howMuch.item).not.toContain(name);
});
