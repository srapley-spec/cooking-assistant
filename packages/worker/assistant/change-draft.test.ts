/** Changing a draft before it is saved: "I have plain flour but no self-raising". */
import { env } from 'cloudflare:workers';
import type { Draft, Recipe } from '@cooking-assistant/core';
import { beforeEach, expect, test, vi } from 'vitest';
import { recipeIds, recipes } from '../../../tests/fixtures/index.ts';
import { applyToDraft } from '../proposals/change-draft.ts';
import { addDraft, removeDraft } from '../store/drafts.ts';
import { cooking, type CookedClient } from '../test/cooked.ts';
import {
  ASKED,
  ID,
  SAID_BACK,
  added,
  answering,
  ask,
  change,
  cookies,
  swap,
  asked,
} from '../test/drafts.ts';
import { toldTo } from '../test/model.ts';
import { household } from '../test/private.ts';

/** As it was after the sentence went in as an ingredient. */
const mistyped: Recipe = {
  ...cookies,
  ingredients: [...cookies.ingredients, { id: 'i-have-plain-flour', item: ASKED }],
};

let client: CookedClient;
beforeEach(async () => {
  client = await cooking();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

const read = (id: string) => client.get<Draft>('GET', `/drafts/${id}`);
const putBack = async (id: string) => (await client.ask('POST', `/drafts/${id}/put-back`)).status;

test('an ingredient nobody has is swapped in the draft, with what it needs and the method', async () => {
  const id = await added();
  const model = answering(...swap);
  expect(await ask(model, id)).toEqual({ draft: { id }, answer: SAID_BACK });
  expect(toldTo(model)).toMatchObject({ person: ASKED, facts: { recipes: [{ id: ID }] } });
  const draft = await read(id);
  expect(draft.recipe.ingredients.map(({ item }) => item)).toEqual([
    'chocolate chips',
    'plain flour',
    'baking powder',
  ]);
  expect(draft.recipe.steps[0]).toMatchObject({
    text: 'Mix in the plain flour and baking powder.',
    uses: ['flour', 'baking-powder'],
  });
  expect(draft.changed).toMatchObject({ asked: ASKED, changes: { length: 4 } });
  expect(draft.changed?.changes[0]).toMatchObject({
    ...{ before: 'self-raising flour', after: 'plain flour' },
    reason: 'There is no self-raising flour.',
  });
  // It is still only a draft, and still says what it was read from.
  expect(draft.source).toEqual({ text: 'Cookies.', notes: 'Chewy.' });
  expect(client.github.message()).not.toContain('New cookies');
});

test('the model is told what to do with a request typed as an ingredient, and how to swap', async () => {
  const id = await added();
  const model = answering(change('ingredients/i-have-plain-flour', null), ...swap);
  await ask(model, id, { recipe: mistyped });
  expect(model.asked[0]?.instructions).toContain('take that ingredient out');
  expect(model.asked[0]?.instructions).toContain('If the person says they do not have');
  expect((await read(id)).recipe.ingredients.map(({ item }) => item)).not.toContain(ASKED);
});

test('the change starts from what is on the screen, and can be taken back to it once', async () => {
  const flags = [{ path: 'ingredients/chips', text: 'Check the packet.' }];
  const id = await added(cookies, flags);
  const corrected = { ...cookies, name: 'Our cookies' };
  await ask(answering(...swap), id, { recipe: corrected });
  expect((await read(id)).recipe.name).toBe('Our cookies');
  expect(await putBack(id)).toBe(204);
  const back = await read(id);
  expect(back).toMatchObject({ recipe: corrected, flags, source: { notes: 'Chewy.' } });
  expect(back.changed).toBeUndefined();
  expect(await putBack(id)).toBe(409);
  expect(await putBack('gone')).toBe(404);
});

test('what was marked stays on its own line, and goes with a line that goes', async () => {
  const id = await added(cookies, [
    { path: 'ingredients/0', text: 'About the chips.' },
    { path: 'ingredients/1', text: 'About the flour.' },
    { path: 'name', text: 'About it all.' },
  ]);
  await ask(
    answering(
      change('ingredients/chips', null),
      change('ingredients/nuts', { id: 'nuts', item: 'nuts, finely chopped' }),
    ),
    id,
  );
  expect((await read(id)).flags).toEqual([
    { path: 'recipe/ingredients/flour', text: 'About the flour.' },
    { path: 'recipe/name', text: 'About it all.' },
    {
      path: 'recipe/ingredients/nuts',
      text: 'No step says when to do this: finely chopped.',
    },
  ]);
});

test('a part of the draft can be changed, and no other recipe', async () => {
  const icing = { ...cookies, id: 'new-icing', name: 'New icing' };
  const recipe = { ...cookies, parts: [{ recipe: icing.id }] };
  const id = await added(recipe, [], [icing]);
  const parts = [icing];
  await ask(answering(change('ingredients/flour/item', 'icing sugar', icing.id)), id, {
    ...{ recipe, parts },
  });
  expect((await read(id)).parts[0]?.ingredients[1]?.item).toBe('icing sugar');
  const elsewhere = answering(change('summary', 'New.', recipeIds.soup));
  await expect(ask(elsewhere, id, { recipe, parts })).rejects.toMatchObject({
    code: 'unavailable',
  });
});

test('a temperature check cannot be lowered, nor an allergen taken off the list', async () => {
  const { [recipeIds.roast]: roast } = recipes;
  if (!roast) throw new Error('There is no such example');
  const hot = { ...roast, id: 'new-roast', name: 'New roast' };
  const id = await added(hot);
  for (const unsafe of [
    change('steps/roast/probes/0/safeMinimum', 60, hot.id),
    change('steps/roast/probes', null, hot.id),
    change('contains', [], hot.id),
  ]) {
    await expect(ask(answering(unsafe), id, { recipe: hot })).rejects.toMatchObject({
      code: 'unavailable',
    });
  }
  expect((await read(id)).changed).toBeUndefined();
});

test('nothing a person checked in the packets counts once the recipe has changed', async () => {
  const soup = { ...cookies, contains: [], checkedFree: ['gluten'] };
  const plain: Recipe = {
    ...soup,
    ingredients: [{ id: 'flour', item: 'rice', quantity: 150, unit: 'g' }],
  };
  const id = await added(plain);
  await ask(answering(change('ingredients/flour/quantity', 100)), id, { recipe: plain });
  const { recipe } = await read(id);
  expect(recipe.ingredients[0]?.quantity).toBe(100);
  expect(recipe).not.toHaveProperty('checkedFree');
});

test('a draft that cannot be used as it stands is refused before the model is asked', async () => {
  const id = await added();
  const model = answering(...swap);
  const broken = { ...cookies, serves: 0 };
  await expect(ask(model, id, { recipe: broken })).rejects.toMatchObject({ code: 'invalid' });
  expect(model.asked).toHaveLength(0);
});

test('a draft saved or thrown away meanwhile is not brought back', async () => {
  const id = await added();
  const model = answering(...swap);
  const slow = {
    ...model,
    ask: async (...given: Parameters<typeof model.ask>) => {
      await removeDraft(env, id);
      return model.ask(...given);
    },
  };
  await expect(ask(slow, id)).rejects.toMatchObject({ code: 'not-found' });
  expect((await client.ask('GET', `/drafts/${id}`)).status).toBe(404);
  await expect(ask(model, 'gone')).rejects.toMatchObject({ code: 'not-found' });
});

test('a name from People is hidden from the model and pointed out in the draft', async () => {
  await client.ask('PUT', '/private/people', { revision: 0, household });
  const id = await added();
  const named = { ...cookies, summary: 'For Robin.' };
  const model = answering(...swap);
  await ask(model, id, { recipe: named, text: 'Robin has no self-raising flour.' });
  expect(toldTo(model).person).not.toContain('Robin');
  const draft = await read(id);
  expect(draft.flags.filter(({ text }) => text.includes('name that is in People'))).toHaveLength(1);
  expect(draft.changed?.asked).toContain('Robin');

  const again = answering(change('name', 'Plain cookies'));
  await ask(again, id, { text: 'Call them plain.' });
  expect(JSON.stringify(toldTo(again))).not.toContain('Robin');
});

test('changes worked out somewhere else are judged and kept the same way', async () => {
  const id = await added();
  const given = { asked: ASKED, changes: swap, revision: 0 };
  const draft = await applyToDraft(env, id, given);
  expect(draft).toMatchObject({ revision: 1, changed: { asked: ASKED, changes: { length: 4 } } });
  expect(draft.said).toEqual([asked(ASKED)]);
  expect(await read(id)).toMatchObject(draft);
  const unsafe = { asked: ASKED, changes: [change('contains', [])] };
  await expect(applyToDraft(env, id, unsafe)).rejects.toMatchObject({ code: 'invalid' });
  await expect(applyToDraft(env, 'gone', given)).rejects.toMatchObject({ code: 'not-found' });
});

test('a name typed as an ingredient is hidden from the model too, and so is the id it makes', async () => {
  await client.ask('PUT', '/private/people', { revision: 0, household });
  const id = await added();
  const typed = { id: 'robin-has-no-self-raising', item: 'Robin has no self-raising' };
  const recipe = {
    ...cookies,
    summary: 'First mix.\nRobin likes it.',
    ingredients: [...cookies.ingredients, typed],
  };
  const model = answering(change('ingredients/added-1', null), ...swap);
  await ask(model, id, { recipe });
  expect(JSON.stringify(toldTo(model)).toLowerCase()).not.toContain('robin');
  expect((await read(id)).recipe.ingredients.map((one) => one.id)).toEqual([
    'chips',
    'flour',
    'baking-powder',
  ]);
});

test('the fixed example never goes into a draft that could be saved', async () => {
  const id = await added();
  const before = await read(id);
  const model = { ...answering(...swap), isExample: true };
  await expect(ask(model, id)).rejects.toMatchObject({ code: 'invalid' });
  expect(await read(id)).toEqual(before);
});

test('it no longer says gluten-free once a change puts gluten in', async () => {
  const claimed: Recipe = {
    ...cookies,
    ...{ contains: [], diet: ['gluten-free', 'vegetarian'] },
    ingredients: [{ id: 'flour', item: 'gluten-free flour', quantity: 150, unit: 'g' }],
  };
  const id = await added(claimed);
  await ask(answering(change('ingredients/flour/item', 'plain flour')), id, { recipe: claimed });
  expect((await read(id)).recipe.diet).toEqual(['vegetarian']);
});

test('a change this page never showed is not taken back from it', async () => {
  const id = await added();
  await applyToDraft(env, id, { asked: ASKED, changes: swap });
  await applyToDraft(env, id, { asked: 'Rename it.', changes: [change('name', 'Theirs')] });
  const back = (revision: number) => client.ask('POST', `/drafts/${id}/put-back`, { revision });
  expect((await back(1)).status).toBe(409);
  expect((await read(id)).recipe.name).toBe('Theirs');
  expect((await back(2)).status).toBe(204);
});

test('a draft changed somewhere else since is neither changed nor saved over', async () => {
  const id = await added();
  await applyToDraft(env, id, { asked: ASKED, changes: swap });
  const model = answering(change('name', 'Mine'));
  await expect(ask(model, id, { revision: 0 })).rejects.toMatchObject({ code: 'conflict' });
  expect(model.asked).toHaveLength(0);
  const stale = { recipe: cookies, parts: [], revision: 0 };
  expect((await client.ask('POST', `/drafts/${id}/confirm`, stale)).status).toBe(409);
  const { recipe, parts, revision } = await read(id);
  const latest = { recipe, parts, revision };
  expect((await client.ask('POST', `/drafts/${id}/confirm`, latest)).status).toBe(201);
});

test('a change made while the model was thinking is not written over', async () => {
  const id = await added();
  const model = answering(change('name', 'Mine'));
  const slow = {
    ...model,
    ask: async (...given: Parameters<typeof model.ask>) => {
      await applyToDraft(env, id, { asked: ASKED, changes: swap });
      return model.ask(...given);
    },
  };
  await expect(ask(slow, id)).rejects.toMatchObject({ code: 'conflict' });
  expect((await read(id)).recipe.name).toBe('New cookies');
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
  expect(await putBack(id)).toBe(204);
  expect((await read(id)).howMuch).toEqual(howMuch);
});
