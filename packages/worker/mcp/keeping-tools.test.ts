import type { Proposal } from '@cooking-assistant/core';
import { env } from 'cloudflare:workers';
import { beforeEach, expect, test } from 'vitest';
import { recipes } from '../../../tests/fixtures/index.ts';
import { call, freshStore, startCook, type Client } from '../test/app.ts';
import { fakeGitHub, type FakeGitHub } from '../test/github.ts';
import homeKitchen from '../config/home-kitchen.json';
import { kitchen } from '../test/private.ts';
import { assistantsPage, connect, use, wordsOf } from '../test/voice.ts';

const RECIPE = 'example-soup';
let token: string;
let client: Client;
let github: FakeGitHub;
beforeEach(async () => {
  github = await fakeGitHub();
  github.elsewhere = assistantsPage;
  await freshStore();
  token = await connect();
  client = await startCook('away');
});

const tell = (name: string, args: object = {}) => use(token, name, args);
const asDevice = (method: string, path: string, body?: unknown) =>
  call(method, path, { token: client.token, body });
const listed = async <T>(path: string, key: string) =>
  (await (await asDevice('GET', path)).json<Record<string, T[]>>())[key] ?? [];
const proposals = () => listed<Proposal>('/proposals', 'proposals');
const feedback = () => listed<object>('/feedback', 'feedback');

const about = { level: 'recipe', id: 'example-roast' };
const change = { recipe: RECIPE, path: 'serves', after: 7, reason: 'There was not enough.' };

test('feedback by voice waits for a yes, and is kept once it gets one', async () => {
  const said = await tell('save_feedback', {
    ...{ target: about, text: 'Just right', verdict: 'keep', by: 'laura' },
  });
  expect(wordsOf(said)).toContain('Waiting for a yes in the app.');
  expect(await feedback()).toEqual([]);
  const [waiting] = await proposals();
  expect(waiting).toMatchObject({
    kind: 'feedback',
    status: 'waiting',
    from: 'voice',
    by: 'laura',
  });
  expect(JSON.parse(wordsOf(said, 1))).toEqual({ proposals: [waiting] });
  expect((await asDevice('POST', `/proposals/${waiting?.id ?? ''}/accept`)).status).toBe(204);
  expect(await feedback()).toMatchObject([
    { cook: client.cook, by: 'laura', text: 'Just right', target: about },
  ]);
});

test('a note after the cook has ended is about that cook, by whoever signed in', async () => {
  await client.post('/finish');
  await tell('save_note', { text: 'Start earlier next time' });
  expect(await feedback()).toEqual([]);
  const [waiting] = await proposals();
  expect(waiting).toMatchObject({ cook: client.cook, target: null });
  await asDevice('POST', `/proposals/${waiting?.id ?? ''}/accept`);
  expect(await feedback()).toMatchObject([{ by: 'sam', verdict: 'note' }]);
});

test('a change to a recipe waits, and commits nothing', async () => {
  const head = github.head;
  const said = await tell('propose_change', change);
  expect(said.result.isError).toBeFalsy();
  expect(await proposals()).toMatchObject([
    { kind: 'recipe', from: 'voice', after: '7', reason: change.reason },
  ]);
  expect((await proposals())[0]).not.toHaveProperty('cook');
  expect(github.head).toBe(head);
});

test('a change to a recipe that was cooked says which cook it came out of', async () => {
  await tell('propose_change', { ...change, recipe: 'example-roast' });
  expect(await proposals()).toMatchObject([{ kind: 'recipe', cook: client.cook }]);
});

test('feedback that names nobody is from the person who signed in', async () => {
  await tell('save_feedback', { target: about, text: 'Just right' });
  expect(await proposals()).toMatchObject([{ by: 'sam' }]);
});

const addLater = (status: string) =>
  env.DB.prepare("INSERT INTO cooks (id, mode, status, created_at) VALUES ('later', 'away', ?, ?)")
    .bind(status, Date.now() + 60_000)
    .run();

test('the cook in progress is meant, even when another was started later', async () => {
  await addLater('finished');
  await tell('save_note', { text: 'Hello' });
  expect(await proposals()).toMatchObject([{ cook: client.cook }]);
});

test('the last meal is meant, not prep done since for another', async () => {
  await client.post('/finish');
  await addLater('prepared');
  await tell('save_note', { text: 'Hello' });
  expect(await proposals()).toMatchObject([{ cook: client.cook }]);
});

test('a change below a safe temperature is refused, and says where', async () => {
  const path = 'steps/roast/probes/0/target';
  const said = await tell('propose_change', {
    ...{ recipe: 'example-roast', path, after: 50, reason: 'Pinker' },
  });
  expect(said.result.isError).toBe(true);
  expect(wordsOf(said)).toContain('steps/roast: ');
  expect(await proposals()).toEqual([]);
});

test.each([
  ['propose_change', { ...change, after: undefined }],
  ['propose_change', { ...change, recipe: 'none' }],
  ['propose_change', { ...change, reason: '' }],
  ['save_feedback', { text: 'Good' }],
  ['save_feedback', { text: 'Good', target: { level: 'recipe', id: 'none' } }],
  ['save_feedback', { text: 'Good', target: about, by: 'a stranger' }],
  ['save_note', { text: ' ' }],
])('%s refuses %j, and keeps nothing', async (name, args) => {
  expect((await tell(name, args)).result.isError).toBe(true);
  expect(await proposals()).toEqual([]);
});

test('with nothing cooked yet there is nothing to keep a note about', async () => {
  await freshStore();
  const said = await tell('save_note', { text: 'Hello' });
  expect(said.result.isError).toBe(true);
  expect(wordsOf(said)).toBe('Nothing has been cooked yet.');
});

test('a recipe is read as it is written', async () => {
  const said = await tell('get_recipe', { id: RECIPE });
  expect(JSON.parse(wordsOf(said, 1))).toMatchObject({ id: RECIPE, v: 1 });
  for (const id of ['none', 'constructor']) {
    expect(wordsOf(await tell('get_recipe', { id }))).toBe('There is no recipe with that id.');
  }
});

test('a recipe read aloud says what was checked, and never what it only claims', async () => {
  const soup = recipes[RECIPE];
  const store = (over: object) =>
    github.commitElsewhere({
      [`recipes/${RECIPE}.json`]: JSON.stringify({ ...soup, diet: ['gluten-free'], ...over }),
    });
  await store({});
  await env.DB.prepare('DELETE FROM data_head').run();
  const claimed = await tell('get_recipe', { id: RECIPE });
  expect(wordsOf(claimed)).toContain('Nobody has checked it for gluten');
  expect(JSON.parse(wordsOf(claimed, 1))).toMatchObject({
    diet: [],
    allergens: [{ id: 'gluten', status: 'unchecked' }],
  });
  await store({ checkedFree: ['gluten'] });
  await env.DB.prepare('DELETE FROM data_head').run();
  const checked = await tell('get_recipe', { id: RECIPE });
  expect(wordsOf(checked)).toContain('Somebody has checked it is free of gluten');
  expect(wordsOf(checked, 1)).not.toContain('checkedFree');
});

test('the kitchen list is the one the app shows, before and after somebody changes it', async () => {
  const known = async () => JSON.parse(wordsOf(await tell('get_kitchen'), 1)) as object;
  expect(await known()).toEqual({ ...homeKitchen, measured: [] });
  await asDevice('PUT', '/private/kitchen', { revision: 0, kitchen });
  expect(await known()).toEqual({ ...kitchen, measured: [] });
});
