/** Talking a recipe over with an assistant of one's own, and sending the changes back. */
import { env } from 'cloudflare:workers';
import type { Proposal } from '@cooking-assistant/core';
import { beforeEach, expect, test } from 'vitest';
import {
  BUTTER,
  change,
  fewer,
  ROAST,
  savedIn,
  sooner,
  SOUP,
  waitingOn,
} from '../test/changing.ts';
import { cooking, type CookedClient } from '../test/cooked.ts';
import { assistantsPage, connect, use, wordsOf } from '../test/voice.ts';

let client: CookedClient;
let token: string;
beforeEach(async () => {
  client = await cooking();
  client.github.elsewhere = assistantsPage;
  token = await connect();
});

const tell = (name: string, args: object = {}) => use(token, name, args);
const send = (changes: object[], recipe = SOUP) => tell('change_recipe', { recipe, changes });
const dataOf = async <T>(name: string, args: object = {}): Promise<T> =>
  JSON.parse(wordsOf(await tell(name, args), 1)) as T;
const waiting = (recipe?: string) => waitingOn(client, recipe);
const accept = (ids: string[]) => client.ask('POST', '/proposals/accept', { ids });

interface Found {
  recipes: { id: string; name: string; ingredients: string[] }[];
}

test('a recipe is found by its name or what is in it, and all are there without asking', async () => {
  const found = async (text?: string) =>
    (await dataOf<Found>('find_recipes', { text })).recipes.map(({ id }) => id);
  expect(await found('example soup')).toEqual([SOUP]);
  expect(await found('leek')).toContain(SOUP);
  expect(await found()).toEqual(expect.arrayContaining([SOUP, ROAST, BUTTER]));
  expect(wordsOf(await tell('find_recipes', { text: 'zzz' }))).toContain('No saved recipe');
});

test('the food at home is what was seen in the cupboard and what is in the freezer', async () => {
  const peas = {
    ...{ id: crypto.randomUUID(), name: 'Peas', place: 'Top', kind: null, amount: null },
    ...{ frozen: null, bestBefore: null, unsure: false },
  };
  expect(wordsOf(await tell('get_food_at_home'))).toContain('Nothing is listed in the freezer.');
  expect((await client.ask('POST', '/private/freezer', { things: [peas] })).status).toBe(201);
  const said = await tell('get_food_at_home');
  expect(wordsOf(said)).toMatch(/2031-01-02: Bouillon, Honey, Salt\.\nIn the freezer: Peas\./);
  expect(JSON.parse(wordsOf(said, 1))).toMatchObject({
    cupboard: { gaps: ['A jar with no label.'] },
    freezer: [{ name: 'Peas' }],
  });
});

test('the food at home goes by what was changed in the app', async () => {
  const path = '/private/cupboard';
  const thing = { name: 'Mace', kind: 'Spices', seenOn: '2031-01-04' };
  await client.ask('POST', path, { id: crypto.randomUUID(), thing });
  await client.ask('PUT', `${path}/listed-honey/gone`, { gone: 'used-up' });
  const said = await tell('get_food_at_home');
  expect(wordsOf(said)).toContain('Bouillon, Salt, Mace.');
  expect(JSON.parse(wordsOf(said, 1))).toMatchObject({
    cupboard: { items: [{ name: 'Bouillon' }, { name: 'Salt' }, thing] },
  });
});

test('with no cupboard list it says so', async () => {
  await client.github.commitElsewhere({ 'config/cupboard.json': null });
  await env.DB.prepare('DELETE FROM data_head').run();
  expect(wordsOf(await tell('get_food_at_home'))).toContain('There is no list');
});

const chopHoney = change('steps/chop/text', 'Warm the honey.');
const inItsPlace = [
  change('ingredients/leeks', { id: 'leeks', item: 'honey', quantity: 20, unit: 'g' }),
  chopHoney,
];
const oneInOneOut = [
  change('ingredients/honey', { id: 'honey', item: 'honey', quantity: 20, unit: 'g' }),
  chopHoney,
  change('steps/chop/uses', ['honey']),
  change('steps/simmer/uses', ['honey', 'stock']),
  change('ingredients/leeks', null),
];

test.each([
  ['in its place', inItsPlace],
  ['put in before the old one goes', oneInOneOut],
])('a swap, %s, waits as one set, and is saved with one yes', async (_, swap) => {
  const before = savedIn(client);
  const said = await send(swap);
  expect(said.result.isError, wordsOf(said)).toBeFalsy();
  expect(wordsOf(said)).toContain(`yes there: https://example.test/change/?recipe=${SOUP}`);
  expect(wordsOf(said)).toContain('Nothing in this recipe checks a temperature.');
  expect(savedIn(client)).toEqual(before);
  const set = await waiting();
  expect(set).toHaveLength(swap.length);
  expect(set.every(({ from, status }) => from === 'voice' && status === 'waiting')).toBe(true);
  expect((await accept(set.map(({ id }) => id))).status).toBe(204);
  const { ingredients, steps } = savedIn(client);
  expect(ingredients.map(({ item }) => item).sort()).toEqual(['honey', 'stock']);
  const honey = ingredients.find(({ item }) => item === 'honey');
  expect(steps[0]).toMatchObject({ text: 'Warm the honey.', uses: [honey?.id] });
});

test('a new set takes the place of the last, and a chat can read the one that is waiting', async () => {
  await send([fewer]);
  expect(await dataOf('get_recipe', { id: SOUP })).toMatchObject({ suggested: [fewer] });
  await send([sooner]);
  expect((await waiting()).map((one) => one.change?.path)).toEqual([sooner.path]);
  await accept((await waiting()).map(({ id }) => id));
  expect(await dataOf('get_recipe', { id: SOUP })).not.toHaveProperty('suggested');
});

test('a change to a part waits on the dish that was talked about', async () => {
  await send([change('summary', 'New.', BUTTER)], ROAST);
  expect(await waiting(ROAST)).toHaveLength(1);
  expect(await waiting(BUTTER)).toEqual([]);
});

test('a set for a recipe just cooked is not on its After page, where half could be accepted', async () => {
  await send([change('summary', 'New.', ROAST)], ROAST);
  expect(await waiting(ROAST)).toHaveLength(1);
  const after = `/proposals?cook=${client.cook}`;
  expect(await client.get('GET', after)).toMatchObject({ proposals: [] });
});

test.each<[string, object[], string]>([
  ['lowers a safe minimum', [change('steps/roast/probes/0/safeMinimum', 60, ROAST)], ROAST],
  ['says it contains nothing', [change('contains', [], ROAST)], ROAST],
  ['changes one place twice', [fewer, change('ingredients/leeks/quantity', 1)], SOUP],
  ['is for another recipe', [change('summary', 'New.', ROAST)], SOUP],
  ['leaves a step using what has gone', [change('steps/chop/uses', ['none'])], SOUP],
])('a set that %s is refused whole, and the one before it stays', async (_, wrong, recipe) => {
  const fine = change('summary', 'Different words.', recipe);
  await send([fine], recipe);
  const kept = await waiting(recipe);
  const said = await send([fine, ...wrong], recipe);
  expect(said.result.isError).toBe(true);
  expect(wordsOf(said)).toMatch(/^changes\/[12]/m);
  expect(await waiting(recipe)).toEqual(kept);
});

test.each([
  [{ recipe: 'none', changes: [fewer] }],
  [{ recipe: 'constructor', changes: [fewer] }],
  [{ recipe: SOUP, changes: [] }],
  [{ recipe: SOUP, changes: [{ ...fewer, value: undefined }] }],
])('%j is refused', async (args) => {
  expect((await tell('change_recipe', args)).result.isError).toBe(true);
  const { proposals } = await client.get<{ proposals: Proposal[] }>('GET', '/proposals');
  expect(proposals).toEqual([]);
});
