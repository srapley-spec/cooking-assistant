/** What a recipe says about who can eat it: a person's own word, and nothing else goes with it. */
import type { Recipe } from '@cooking-assistant/core';
import { beforeEach, expect, test } from 'vitest';
import { recipes } from '../../../tests/fixtures/index.ts';
import { call, freshStore, signIn } from '../test/app.ts';
import { fakeGitHub, type FakeGitHub } from '../test/github.ts';

const SOUP = 'recipes/example-soup.json';
const soup = { ...recipes['example-soup'], contains: ['celery', 'milk'], diet: ['vegetarian'] };

let github: FakeGitHub;
let token: string;
beforeEach(async () => {
  github = await fakeGitHub();
  await freshStore();
  await github.commitElsewhere({ [SOUP]: JSON.stringify(soup) });
  ({ token } = await signIn());
});

const declare = (body: object, id = 'example-soup') =>
  call('PUT', `/recipes/${id}/declared`, { token, body });

test('a person can take something off what a recipe contains, and only that changes', async () => {
  expect((await declare({ contains: ['celery'] })).status).toBe(201);
  expect(github.json<Recipe>(SOUP)).toEqual({ ...soup, contains: ['celery'] });
});

test('saying what it suits never declares what it contains', async () => {
  const { contains, ...silent } = soup;
  expect(contains).toHaveLength(2);
  await github.commitElsewhere({ [SOUP]: JSON.stringify(silent) });
  expect((await declare({ diet: ['vegan'] })).status).toBe(201);
  expect(github.json<Recipe>(SOUP)).toEqual({ ...silent, diet: ['vegan'] });
});

test('a change somebody else made meanwhile is kept', async () => {
  const theirs = JSON.stringify({ ...soup, serves: 9 });
  github.beforeMove = () => github.commitElsewhere({ [SOUP]: theirs });
  expect((await declare({ contains: [] })).status).toBe(201);
  expect(github.json<Recipe>(SOUP)).toEqual({ ...soup, serves: 9, contains: [] });
});

test('nothing said, or about no recipe, is refused', async () => {
  const { head } = github;
  expect((await declare({})).status).toBe(422);
  expect((await declare({ contains: [] }, 'none')).status).toBe(404);
  expect(github.head).toBe(head);
});
