import type { Proposal } from '@cooking-assistant/core';
import { beforeEach, expect, test } from 'vitest';
import { call, freshStore, startCook, type Client } from '../test/app.ts';
import { fakeGitHub, type FakeGitHub } from '../test/github.ts';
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
  expect(waiting).toMatchObject({ kind: 'feedback', status: 'waiting', from: 'voice' });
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
  expect(github.head).toBe(head);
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
    expect((await tell('get_recipe', { id })).result.isError).toBe(true);
  }
});

test('the kitchen list is the one the app shows, once there is one', async () => {
  expect(wordsOf(await tell('get_kitchen'))).toBe('No kitchen list has been saved yet.');
  await asDevice('PUT', '/private/kitchen', { revision: 0, kitchen });
  expect(JSON.parse(wordsOf(await tell('get_kitchen'), 1))).toEqual(kitchen);
});
