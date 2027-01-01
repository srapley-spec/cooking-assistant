/** How much a person said a new recipe should make is what is written, whatever the model says. */
import { env } from 'cloudflare:workers';
import type { Draft, HowMuchWanted, Recipe } from '@cooking-assistant/core';
import { beforeEach, expect, test, vi } from 'vitest';
import { recipes } from '../../../tests/fixtures/index.ts';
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
