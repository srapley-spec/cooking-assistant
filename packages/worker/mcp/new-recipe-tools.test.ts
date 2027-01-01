/** Writing a new recipe with an assistant of one's own, and sending it to the app. */
import { env } from 'cloudflare:workers';
import {
  MADE_UP,
  type Draft,
  type Household,
  type Kitchen,
  type Recipe,
} from '@cooking-assistant/core';
import { beforeEach, expect, test } from 'vitest';
import { rulesForNew } from '../assistant/prompts/index.ts';
import { addDraft } from '../store/drafts.ts';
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

const celery = { id: 'celery', item: 'celery', quantity: 2 };
const withCelery = { ...tray, ingredients: [...tray.ingredients, celery] };
/** Robin lives elsewhere, so only counts once somebody says so. */
const visiting = {
  ...household,
  people: household.people.map((one) => ({ ...one, eatsHere: one.id !== 'robin' })),
  needs: [{ id: 'n', who: 'robin', label: 'Need', avoid: ['celery'] }],
};

test('one that somebody eating cannot have is sent back, and the draft says what it leaves out', async () => {
  await putPeople({ needs: [{ id: 'n', who: 'robin', label: 'Need', avoid: ['celery'] }] });
  const said = await send(withCelery);
  expect(said.result.isError).toBe(true);
  expect(wordsOf(said)).toContain('somebody eating cannot have: celery');
  expect(await drafts()).toEqual([]);
  expect((await send()).result.isError).toBeFalsy();
  expect((await draft()).flags[0]?.text).toContain('Made to be: no celery');
});

test('only whoever is eating counts, by the names the chat was given', async () => {
  await client.get('PUT', '/private/people', { revision: 0, household: visiting });
  expect((await send(withCelery, { eating: ['robin '] })).result.isError).toBe(true);
  const unknown = await send(withCelery, { eating: ['Nobody'] });
  expect(wordsOf(unknown)).toContain('Nobody: not in People');
  expect(await drafts()).toEqual([]);
  expect((await send(withCelery)).result.isError).toBeFalsy();
});

const swapCarrots = (id: string, item: string, revision: number, recipe = tray.id) =>
  tell('change_draft', {
    ...{ id, revision, asked: 'Swap it.' },
    changes: [change('ingredients/carrots/item', item, recipe)],
  });

test.each([
  ['somebody who lives here', { eatsHere: true }, {}],
  ['a guest it was made for', { eatsHere: false }, { eating: ['Robin'] }],
])('a change that %s cannot have says so, in place of what it left out', async (_, here, over) => {
  const people = household.people.map((one) => (one.id === 'robin' ? { ...one, ...here } : one));
  await putPeople({ people, needs: visiting.needs });
  await send(tray, over);
  const { id } = await draft();
  const wrong = wordsOf(await swapCarrots(id, 'celery', 0));
  expect(wrong).toMatch(/Not for everybody: .*Robin can’t have celery/);
  expect(wrong).not.toContain('Made to be');
  expect(await draft()).toMatchObject({ howMuch: FOR_TWO });
  await client.ask('POST', `/drafts/${id}/put-back`);
  expect(await draft()).toMatchObject({ howMuch: FOR_TWO });
  expect(JSON.parse(wordsOf(await tell('get_draft', { id }), 1))).toMatchObject({
    howMuch: FOR_TWO,
  });
  await swapCarrots(id, 'celery', 2);
  const mended = wordsOf(await swapCarrots(id, 'parsnips', 3));
  expect(mended).toContain('Made to be: no celery');
  expect(mended).not.toContain('Not for everybody');
});

test('what is in a part counts too', async () => {
  await putPeople({ needs: visiting.needs });
  const dish = {
    ...{ v: 1, id: 'dish', name: 'Dish', serves: 2, contains: [], diet: [], fixedAmounts: false },
    ...{ parts: [{ recipe: tray.id }], ingredients: [] },
    steps: [{ id: 'serve', text: 'Serve it.', kind: 'action' }],
  };
  const said = await send(dish, { parts: [tray] });
  expect(said.result.isError, wordsOf(said)).toBeFalsy();
  const { id } = await draft();
  expect(wordsOf(await swapCarrots(id, 'celery', 0))).toContain('Robin can’t have celery');
});

test('a draft that was read from somewhere was made for nobody, so it says nothing', async () => {
  await putPeople({ needs: visiting.needs });
  const source = { title: 'A book invented for tests' };
  const id = await addDraft(env, {
    ...{ recipe: { ...tray, source } as Recipe, parts: [], flags: [], isExample: false },
    source: { images: [] },
  });
  expect(wordsOf(await swapCarrots(id, 'celery', 0))).not.toContain('Not for everybody');
});

test.each([
  ['the words', 'summary', 'Without celery, for Robin.'],
  ['a new line', 'summary', 'Stir well.\nRobin likes it.'],
  ['a new id', 'ingredients/salt-for-robin', { item: 'salt' }],
  ['an id inside', 'ingredients', [{ id: 'salt-for-robin', item: 'salt' }]],
])('a name cannot go in %s of a saved recipe, which is public', async (_, path, value) => {
  await putPeople();
  const { recipe } = change(path, value);
  const set = [change(path, value)];
  for (const [name, args] of [
    ['change_recipe', { recipe, changes: set }],
    ['propose_change', { recipe, path, after: value, reason: 'As asked.' }],
  ] as const) {
    const said = await tell(name, args);
    expect(said.result.isError, name).toBe(true);
    expect(wordsOf(said)).toContain('uses a name that is in People');
  }
  const { proposals } = await client.get<{ proposals: object[] }>('GET', '/proposals');
  expect(proposals).toEqual([]);
});

test('a change that only takes something out may name it', async () => {
  await putPeople();
  const { recipe, path } = change('steps/cake-for-robin', null);
  const said = await tell('change_recipe', { recipe, changes: [change(path, null)] });
  // It is still refused, because this recipe has no such step.
  expect(wordsOf(said)).not.toContain('uses a name that is in People');
  expect(said.result.isError).toBe(true);
});

interface Told {
  rules: string[];
  facts: Record<string, unknown>;
}

test('the rules come with what they are about, and with who cannot have what', async () => {
  await client.get('PUT', '/private/people', { revision: 0, household: visiting });
  const { rules, facts } = JSON.parse(wordsOf(await tell('get_recipe_rules'), 1)) as Told;
  const about = rules.flatMap((rule) =>
    [...rule.matchAll(/`facts\.(\w+)`/g)].map(([, one]) => one),
  );
  expect(Object.keys(facts)).toEqual(expect.arrayContaining([...new Set(about)]));
  expect(rules.join()).not.toContain('person-1');
  expect(facts).toMatchObject({ mustAvoid: [] });
  const robin = { name: 'Robin', usuallyEats: false, cannotHave: ['celery'], hasToBe: [] };
  expect(facts['people']).toContainEqual(robin);
  expect(JSON.stringify(facts)).not.toContain('"model"');
  expect(wordsOf(await tell('get_food_at_home'))).toContain('Robin cannot have celery.');
});

test('a rule about something a chat is not given is left out', () => {
  expect(rulesForNew([]).join()).not.toContain('`facts.');
  expect(rulesForNew(['foods']).join()).toContain('`facts.foods` is the only source');
});
