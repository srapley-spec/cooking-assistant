/** Writing a new recipe with an assistant of one's own, and sending it to the app. */
import { MADE_UP, type Draft, type Household, type Kitchen } from '@cooking-assistant/core';
import { beforeEach, expect, test } from 'vitest';
import { rulesForNew } from '../assistant/prompts/index.ts';
import { change } from '../test/changing.ts';
import { cooking, type CookedClient } from '../test/cooked.ts';
import { household, kitchen } from '../test/private.ts';
import { assistantsPage, connect, use, wordsOf } from '../test/voice.ts';

const ASKED = 'I have carrots and an hour. Something warm.';
const FOR_TWO = { by: 'people', people: 2 };
const BY_CARROTS = { by: 'ingredient', item: 'carrots', quantity: 500, unit: 'g' };
const tray = {
  ...{ v: 1, id: 'carrot-tray', name: 'Carrot tray', serves: 2, fixedAmounts: false },
  ...{ contains: [], diet: ['vegetarian', 'vegan'] },
  ingredients: [{ id: 'carrots', item: 'carrots', quantity: 500, unit: 'g' }],
  steps: [{ id: 'chop', text: 'Chop the carrots.', kind: 'action', uses: ['carrots'] }],
};

let client: CookedClient;
let token: string;
beforeEach(async () => {
  client = await cooking();
  client.github.elsewhere = assistantsPage;
  token = await connect();
});

const tell = (name: string, args: object = {}) => use(token, name, args);
const send = (recipe: object = tray, over: object = {}) =>
  tell('create_recipe', { asked: ASKED, howMuch: FOR_TWO, recipe, foodsUsed: [], ...over });
const drafts = async () => (await client.get<{ drafts: Draft[] }>('GET', '/drafts')).drafts;
const draft = async () => client.get<Draft>('GET', `/drafts/${(await drafts())[0]?.id}`);
const putPeople = (more: Partial<Household> = {}) =>
  client.get('PUT', '/private/people', { revision: 0, household: { ...household, ...more } });
const cannotHave = (avoid: string[]) =>
  putPeople({ needs: [{ id: 'n', who: 'kit', label: 'Need', avoid }] });

test('a recipe goes in the app as a draft, with the link, and nothing is saved', async () => {
  const { head } = client.github;
  const said = await send();
  expect(said.result.isError, wordsOf(said)).toBeFalsy();
  const kept = await draft();
  expect(kept).toMatchObject({
    recipe: { ...tray, untested: true, source: { title: MADE_UP } },
    source: { text: ASKED },
  });
  expect(kept).not.toHaveProperty('example');
  expect(wordsOf(said)).toContain(`https://example.test/drafts/?id=${kept.id}`);
  expect(JSON.parse(wordsOf(said, 1))).toMatchObject({ id: kept.id, revision: 0 });
  expect(client.github.head).toBe(head);
});

test('a person saves it in the app, and it is then a recipe like any other', async () => {
  await send();
  const { id, recipe, parts } = await draft();
  await client.get('POST', `/drafts/${id}/confirm`, { recipe, parts });
  expect(wordsOf(await tell('find_recipes', { text: 'carrot tray' }))).toContain('carrot-tray');
});

test.each<[string, object, object, string]>([
  ['does not fit the format', { ...tray, steps: [{ id: 'chop' }] }, {}, 'steps'],
  ['takes an id there is', { ...tray, id: 'example-soup' }, {}, 'is the id of a recipe there is'],
  ['uses what it does not list', { ...tray, ingredients: [] }, {}, 'carrots'],
  [
    'sets a safe temperature of its own',
    {
      ...tray,
      steps: [
        ...tray.steps,
        {
          ...{ id: 'roast', text: 'Roast.', kind: 'probe', minutes: 40 },
          probes: [{ place: 'middle', target: 60, safeMinimum: 55 }],
        },
      ],
    },
    {},
    'safeMinimum',
  ],
])('one that %s is refused, saying why, and nothing is kept', async (_, recipe, over, why) => {
  const said = await send(recipe, over);
  expect(said.result.isError).toBe(true);
  expect(wordsOf(said)).toContain(why);
  expect(await drafts()).toEqual([]);
});

test.each<[string, object, object | undefined, string | null]>([
  ['serves who it was asked for', tray, FOR_TWO, null],
  ['serves too few', tray, { by: 'people', people: 6 }, 'it has to serve 6'],
  [
    'is sized by what there is',
    { ...tray, keyIngredient: 'carrots', fixedAmounts: true },
    BY_CARROTS,
    null,
  ],
  ['leaves out which ingredient sets it', tray, BY_CARROTS, 'recipe/keyIngredient'],
  [
    'uses less than there is',
    { ...tray, keyIngredient: 'carrots', fixedAmounts: true },
    { ...BY_CARROTS, quantity: 800 },
    'exactly 800 g',
  ],
  ['comes without anybody having been asked', tray, undefined, 'howMuch'],
])('how much to make: one that %s', async (_, recipe, howMuch, why) => {
  const said = await send(recipe, { howMuch });
  expect(said.result.isError ?? false, wordsOf(said)).toBe(why !== null);
  expect(wordsOf(said)).toContain(why ?? 'Not saved yet');
  expect(await drafts()).toHaveLength(why === null ? 1 : 0);
});

test('a step that leaves out the oven to use is sent back to be put right', async () => {
  const ours: Kitchen = {
    ...kitchen,
    equipment: [{ id: 'big-oven', label: 'Big oven', modes: ['Fan'] }],
  };
  await client.get('PUT', '/private/kitchen', { revision: 0, kitchen: ours });
  const bake = {
    id: 'bake',
    text: 'Bake the carrots.',
    kind: 'fixed',
    minutes: 30,
    endText: 'Out.',
  };
  const said = await send({ ...tray, steps: [...tray.steps, bake] });
  expect(said.result.isError, wordsOf(said)).toBeFalsy();
  expect(wordsOf(said)).toContain('recipe/steps/1: cooks something');
  expect((await draft()).flags).toContainEqual({
    path: 'steps/1',
    text: 'This does not say which of your equipment to use.',
  });
});

test('the app says who cannot have it, the chat is not told, and a swap takes it away', async () => {
  await cannotHave(['celery']);
  const celery = { id: 'celery', item: 'celery', quantity: 2 };
  const said = await send({ ...tray, ingredients: [...tray.ingredients, celery] });
  expect(said.result.isError, wordsOf(said)).toBeFalsy();
  const { id, flags } = await draft();
  expect(flags[0]?.text).toMatch(/^Not for everybody: .*celery.*Kit can’t have/);
  for (const one of [said, await tell('get_draft', { id })]) {
    expect(JSON.stringify(one)).not.toMatch(/kit\b|for everybody|can’t have/i);
  }
  const swap = [change('ingredients/celery/item', 'fennel', tray.id)];
  const swapped = await tell('change_draft', { id, revision: 0, asked: 'No.', changes: swap });
  expect(swapped.result.isError, wordsOf(swapped)).toBeFalsy();
  expect((await draft()).flags.map(({ text }) => text).join()).not.toContain('Kit');
  const back = [change('ingredients/celery/item', 'celery', tray.id)];
  await tell('change_draft', { id, revision: 1, asked: 'Back.', changes: back });
  expect((await draft()).flags[0]?.text).toContain('Kit can’t have');
});

interface Told {
  rules: string[];
  facts: Record<string, unknown>;
}

test('the rules come with what they are about, and with nobody’s name or needs', async () => {
  await cannotHave(['celery']);
  const { rules, facts } = JSON.parse(wordsOf(await tell('get_recipe_rules'), 1)) as Told;
  expect(Object.keys(facts)).toEqual(
    expect.arrayContaining(['recipeFormat', 'equipment', 'cupboard', 'freezer', 'foods', 'eating']),
  );
  const about = rules.flatMap((rule) =>
    [...rule.matchAll(/`facts\.(\w+)`/g)].map(([, one]) => one),
  );
  expect(about).toContain('equipment');
  expect(Object.keys(facts)).toEqual(expect.arrayContaining([...new Set(about)]));
  expect(facts).not.toHaveProperty('mustAvoid');
  const all = JSON.stringify({ rules, facts });
  expect(all).not.toMatch(/\bkit\b/i);
  expect(all).not.toContain('"model"');
  expect(rules.join()).toContain('ask whether anybody eating cannot have something');
});

test('a rule about something a chat is not given is left out', () => {
  expect(rulesForNew([]).join()).not.toContain('`facts.');
  expect(rulesForNew(['foods']).join()).toContain('`facts.foods` is the only source');
});

test('a made-up id in it is refused', async () => {
  await putPeople();
  const said = await send({ ...tray, name: 'Tray for person-1' });
  expect(wordsOf(said)).toContain('says person-1');
});
