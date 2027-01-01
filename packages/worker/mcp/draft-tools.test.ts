/** Talking over a recipe that has not been saved yet, with an assistant of one's own. */
import { env } from 'cloudflare:workers';
import type { Draft, Recipe } from '@cooking-assistant/core';
import { beforeEach, expect, test } from 'vitest';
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

test('a chat is told what was said and who it is for, as it is kept in the app', async () => {
  await client.ask('PUT', '/private/people', { revision: 0, household });
  const asked = 'Robin cannot have celery.';
  const done = await send({ asked, changes: [change('name', 'Cookies for Robin')] });
  const read = JSON.parse(wordsOf(done, 1)) as Draft;
  expect(read).toMatchObject({ changed: { asked }, said: [{ by: 'person', text: asked }] });
  // Saved recipes are public, so the name is pointed out.
  expect(wordsOf(done)).toContain('To check: This uses a name that is in People.');
});

test.each([
  ['after a line break', 'summary', 'Stir well.\nRobin likes it.'],
  ['in an id', 'ingredients/salt-for-robin', { id: 'salt-for-robin', item: 'salt' }],
])('a name %s is pointed out too', async (_, path, value) => {
  await client.ask('PUT', '/private/people', { revision: 0, household });
  const done = await send({ changes: [change(path, value)] });
  expect(wordsOf(done)).toContain('To check: This uses a name that is in People.');
});
