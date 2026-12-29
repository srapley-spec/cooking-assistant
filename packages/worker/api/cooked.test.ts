/** Marking a recipe as cooked, and taking that back. */
import type { Recipe } from '@cooking-assistant/core';
import { beforeEach, expect, test } from 'vitest';
import { recipes } from '../../../tests/fixtures/index.ts';
import { call, freshStore, signIn } from '../test/app.ts';
import { fakeGitHub, type FakeGitHub } from '../test/github.ts';

const ROAST = 'example-roast';
const BUTTER = 'example-butter';
const SOUP = 'example-soup';

let github: FakeGitHub;
let token: string;
beforeEach(async () => {
  github = await fakeGitHub();
  await freshStore();
  ({ token } = await signIn());
});

const ask = async (path: string, body?: unknown) =>
  (await call('POST', `/recipes/${path}`, { token, body })).status;
const stored = (id: string) => github.json<Recipe>(`recipes/${id}.json`);
const untested = (...ids: string[]) => ids.map((id) => stored(id).untested === true);

test('a recipe can go back to not cooked yet, nothing else about it changes, and who said so is not public', async () => {
  expect(await ask(`${SOUP}/not-cooked`)).toBe(204);
  expect(stored(SOUP)).toEqual({ ...recipes[SOUP], untested: true });
  expect(github.message()).toBe(`Not cooked yet: ${stored(SOUP).name}`);
});

test('undoing puts the mark back on what lost it, and leaves a part cooked before as it was', async () => {
  await ask(`${ROAST}/not-cooked`);
  await ask(`${ROAST}/cooked`);
  await ask(`${ROAST}/not-cooked`, { recipes: [ROAST] });
  expect(untested(ROAST, BUTTER)).toEqual([true, false]);
  await ask(`${ROAST}/not-cooked`, { recipes: [ROAST, BUTTER] });
  expect(untested(ROAST, BUTTER)).toEqual([true, true]);
  await ask(`${ROAST}/cooked`);
  expect(untested(ROAST, BUTTER)).toEqual([false, false]);
});

test('saying it twice makes one commit', async () => {
  await ask(`${SOUP}/not-cooked`);
  const { head } = github;
  expect(await ask(`${SOUP}/not-cooked`)).toBe(204);
  expect(github.head).toBe(head);
});

test('a recipe that is not in this one is refused, and nothing is changed', async () => {
  const { head } = github;
  expect(await ask(`${ROAST}/not-cooked`, { recipes: [SOUP] })).toBe(422);
  expect(github.head).toBe(head);
});

test('a recipe somebody writes starts as not cooked yet', async () => {
  const pie = { ...recipes[SOUP], id: 'new-pie', name: 'New pie' };
  await call('POST', '/recipes', { token, body: pie });
  expect(untested('new-pie')).toEqual([true]);
});
