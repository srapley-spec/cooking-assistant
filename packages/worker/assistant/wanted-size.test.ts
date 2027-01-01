/** How much a person said a new recipe should make is what is written, whatever the model says. */
import { env } from 'cloudflare:workers';
import type { Draft, HowMuchWanted, Recipe } from '@cooking-assistant/core';
import { beforeEach, expect, test, vi } from 'vitest';
import { recipes } from '../../../tests/fixtures/index.ts';
import { addDraft } from '../store/drafts.ts';
import { answering, ask, cookies, swap } from '../test/drafts.ts';
import { scriptedModel, toldTo, type ScriptedModel } from '../test/model.ts';
import { privateClient, type PrivateClient } from '../test/private.ts';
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
    'keyIngredient',
    'fixedAmounts',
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

test('how much it was asked to make is told each time, and stays when a change is put back', async () => {
  const howMuch = { by: 'ingredient' as const, item: 'bananas', quantity: 5 };
  const source = { text: 'Cookies.', images: [] };
  const made = { recipe: cookies, parts: [], flags: [], source, howMuch, isExample: false };
  const id = await addDraft(env, made);
  const model = answering(...swap);
  await ask(model, id);
  expect(toldTo(model).facts).toMatchObject({ howMuch });
  expect((await read(id)).howMuch).toEqual(howMuch);
  expect((await client.ask('POST', `/drafts/${id}/put-back`)).status).toBe(204);
  expect((await read(id)).howMuch).toEqual(howMuch);
});
