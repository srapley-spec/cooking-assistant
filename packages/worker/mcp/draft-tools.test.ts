/** Talking over a recipe that has not been saved yet, with an assistant of one's own. */
import { env } from 'cloudflare:workers';
import type { Draft, Recipe } from '@cooking-assistant/core';
import { beforeEach, describe, expect, test } from 'vitest';
import { leftOut } from '../assistant/made-to-be.ts';
import { addDraft } from '../store/drafts.ts';
import { change as changeIn } from '../test/changing.ts';
import { cooking, type CookedClient } from '../test/cooked.ts';
import { household } from '../test/private.ts';
import { assistantsPage, connect, use, wordsOf } from '../test/voice.ts';

const ASKED = 'I have plain flour but no self-raising.';
const cookies: Recipe = {
  ...{ v: 1, id: 'new-cookies', name: 'New cookies', serves: 4 },
  source: { title: 'Invented for tests' },
  diet: ['gluten-free'],
  ingredients: [{ id: 'flour', item: 'self-raising flour', quantity: 150, unit: 'g' }],
  steps: [{ id: 'mix', text: 'Mix in the self-raising flour.', kind: 'action', uses: ['flour'] }],
};
const change = (path: string, value: unknown) => changeIn(path, value, cookies.id);
const swap = [
  change('ingredients/flour/item', 'plain flour'),
  change('steps/mix/text', 'Mix in the plain flour.'),
];

let client: CookedClient;
let token: string;
let id: string;
beforeEach(async () => {
  client = await cooking();
  client.github.elsewhere = assistantsPage;
  token = await connect();
  id = await addDraft(env, {
    ...{ recipe: cookies, parts: [], isExample: false },
    flags: [{ path: 'serves', text: 'Check how many it serves.' }],
    source: { text: 'Typed by somebody.', images: [{ type: 'image/jpeg', data: 'AAAA' }] },
  });
});

const tell = (name: string, args: object = {}) => use(token, name, args);
const send = (over: object = {}) =>
  tell('change_draft', { id, revision: 0, asked: ASKED, changes: swap, ...over });
const stored = () => client.get<Draft>('GET', `/drafts/${id}`);
const flour = async () => (await stored()).recipe.ingredients[0]?.item;

test('a recipe that is not saved yet is found beside the saved ones', async () => {
  const said = await tell('find_recipes', { text: 'zzz' });
  expect(wordsOf(said)).toContain(`Not saved yet:\nNew cookies (${id})`);
  expect(JSON.parse(wordsOf(said, 1))).toEqual({
    recipes: [],
    drafts: [{ id, name: 'New cookies' }],
  });
});

test('it is read with what is left to check, without the photos or what it claims', async () => {
  const said = await tell('get_draft', { id });
  const read = JSON.parse(wordsOf(said, 1)) as object;
  expect(read).toMatchObject({
    ...{ id, revision: 0, page: `https://example.test/drafts/?id=${id}` },
    recipe: { id: cookies.id, diet: [], allergens: [{ id: 'gluten', status: 'contains' }] },
  });
  expect(read).not.toHaveProperty('source');
  expect(wordsOf(said)).toContain('To check: Check how many it serves.');
  expect(wordsOf(said)).toContain('Not saved yet.');
});

test('a swap changes it at once, is shown in the app, can be put back, and saves nothing', async () => {
  const { head } = client.github;
  const answer = 'Plain flour needs baking powder too.';
  const said = await send({ answer });
  expect(said.result.isError, wordsOf(said)).toBeFalsy();
  expect(wordsOf(said)).toContain('was self-raising flour, is now plain flour');
  expect(await stored()).toMatchObject({
    ...{ revision: 1, changed: { asked: ASKED, changes: { length: 2 } } },
    recipe: { steps: [{ text: 'Mix in the plain flour.' }] },
    said: [
      { by: 'person', text: ASKED },
      { by: 'assistant', text: answer },
    ],
  });
  expect(client.github.head).toBe(head);
  expect((await client.ask('POST', `/drafts/${id}/put-back`)).status).toBeLessThan(300);
  expect(await flour()).toBe('self-raising flour');
});

test('one that was changed since it was read is left alone', async () => {
  await send();
  const late = await send({ changes: [change('serves', 6)] });
  expect(late.result.isError).toBe(true);
  expect(wordsOf(late)).toContain('changed somewhere else');
  expect((await stored()).recipe.serves).toBe(4);
  expect((await send({ revision: 1, changes: [change('serves', 6)] })).result.isError).toBeFalsy();
  expect((await stored()).recipe.serves).toBe(6);
});

test.each<[string, object]>([
  ['says it suits a diet', { changes: [change('diet', ['gluten-free', 'vegan'])] }],
  ['is for a saved recipe', { changes: [changeIn('summary', 'New.')] }],
  ['has no revision', { revision: undefined }],
  ['changes nothing', { changes: [] }],
  ['names no draft there is', { id: 'none' }],
])('a set that %s is refused, and the draft stays as it was', async (_, over) => {
  expect((await send(over)).result.isError).toBe(true);
  expect(await stored()).toMatchObject({ revision: 0, recipe: { serves: 4 } });
  expect(await flour()).toBe('self-raising flour');
});

test('a draft that is not there is said so', async () => {
  expect(wordsOf(await tell('get_draft', { id: 'none' }))).toBe('There is no draft with that id.');
});

test('an example is said to be one', async () => {
  const example = await addDraft(env, {
    ...{ recipe: cookies, parts: [], flags: [], isExample: true },
    source: { images: [] },
  });
  const found = await tell('find_recipes', { text: 'zzz' });
  expect(wordsOf(found)).toContain(`Only an example: New cookies (${example})`);
  const read = await tell('get_draft', { id: example });
  expect(wordsOf(read)).toContain('Made up as an example');
  expect(JSON.parse(wordsOf(read, 1))).toMatchObject({ example: true });
  expect(JSON.parse(wordsOf(await tell('get_draft', { id }), 1))).not.toHaveProperty('example');
});

const NEED = 'Kit has coeliac disease, so make it without gluten.';
const MARK = 'Check how much.';
const about: Recipe = {
  ...cookies,
  name: 'Cookies for Kit',
  ingredients: [
    ...cookies.ingredients,
    { id: 'kit-has-no-sugar', item: 'sugar, as Kit has none', quantity: 20, unit: 'g' },
  ],
};
const kitless = (said: Awaited<ReturnType<typeof tell>>) => {
  const all = JSON.stringify(said);
  expect(all).not.toMatch(/\bkit\b/i);
  expect(all).not.toContain('coeliac');
  expect(all).not.toContain('kit-has');
  return said;
};

describe('with people listed', () => {
  const named = () => stored().then(({ recipe }) => recipe);

  beforeEach(async () => {
    await client.ask('PUT', '/private/people', { revision: 0, household });
    id = await addDraft(env, {
      ...{ recipe: about, parts: [], isExample: false },
      flags: [
        { path: 'name', text: 'Is this for Kit?' },
        ...leftOut({ mustAvoid: ['coeliac'], mustSuit: [] }),
        { path: 'ingredients/kit-has-no-sugar/quantity', text: MARK },
      ],
      source: { text: NEED, images: [] },
    });
  });

  test('a chat is told no name, nor what was said about anybody', async () => {
    await send({ asked: NEED, answer: 'Kit can have this one.' });
    expect(await stored()).toMatchObject({ revision: 1, changed: { asked: NEED } });
    kitless(await tell('find_recipes', { text: 'zzz' }));
    const read = JSON.parse(wordsOf(kitless(await tell('get_draft', { id })), 1)) as object;
    expect(read).toMatchObject({ changed: [{ after: 'plain flour' }, {}] });
    expect(read).not.toHaveProperty('said');
  });

  test('nor by what a change or a refusal answers, and the draft keeps the name', async () => {
    const done = await send({ asked: NEED, changes: [change('name', 'Biscuits for Kit')] });
    expect(done.result.isError, wordsOf(done)).toBeFalsy();
    kitless(done);
    expect(await named()).toMatchObject({ name: 'Biscuits for Kit' });
    const refused = await send({ revision: 1, changes: [change('diet', ['vegan'])] });
    expect(refused.result.isError).toBe(true);
    kitless(refused);
  });

  test('an ingredient is changed under the id the chat was shown', async () => {
    const ofDraft = (said: Awaited<ReturnType<typeof tell>>) =>
      JSON.parse(wordsOf(kitless(said), 1)) as Draft;
    const read = ofDraft(await tell('get_draft', { id }));
    const shown = read.recipe.ingredients[1]?.id ?? '';
    const mark = { path: `ingredients/${shown}/quantity`, text: MARK };
    expect(read.flags).toContainEqual(mark);
    const said = await send({ changes: [change(`ingredients/${shown}/item`, 'honey')] });
    expect(said.result.isError, wordsOf(said)).toBeFalsy();
    expect((await named()).ingredients[1]).toMatchObject({ item: 'honey' });
    const { flags } = ofDraft(said);
    expect(flags).toContainEqual({ ...mark, path: expect.stringContaining(mark.path) as string });
    await client.ask('POST', `/drafts/${id}/put-back`);
    expect(ofDraft(await tell('get_draft', { id })).flags).toContainEqual(mark);
  });

  test.each<[string, object]>([
    ['a change', { changes: [change('name', 'Cookies for person-1')] }],
    ['what was asked', { asked: 'Make it for person-1.' }],
    ['the answer', { answer: 'Done for person-1.' }],
  ])('a made-up id in %s is refused', async (_, over) => {
    const said = await send(over);
    expect(said.result.isError).toBe(true);
    expect(wordsOf(said)).toContain('says person-1');
    expect(await stored()).toMatchObject({ revision: 0, recipe: { name: 'Cookies for Kit' } });
  });
});
