/** What a recipe says about who can eat it: a person's own word, and nothing else goes with it. */
import { whatIsChecked, type Recipe } from '@cooking-assistant/core';
import { beforeEach, expect, test } from 'vitest';
import { recipes } from '../../../tests/fixtures/index.ts';
import { call, freshStore, signIn } from '../test/app.ts';
import { fakeGitHub, type FakeGitHub } from '../test/github.ts';

const SOUP = 'recipes/example-soup.json';
const example = recipes['example-soup'];
if (!example) throw new Error('There is no such example');
const soup = { ...example, contains: ['celery', 'milk'], diet: ['vegetarian'] };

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
const contains = (entry: string, on: boolean) => ({ list: 'contains', entry, on });

test('a person can take something off what a recipe contains, and only that changes', async () => {
  const response = await declare(contains('Milk', false));
  expect(response.status).toBe(201);
  expect(await response.json()).toMatchObject({ entries: ['celery'] });
  expect(github.json<Recipe>(SOUP)).toEqual({ ...soup, contains: ['celery'] });
});

test('an entry the screen had not seen is kept, and sent back', async () => {
  const theirs = { ...soup, serves: 9, contains: ['celery', 'milk', 'nuts'] };
  github.beforeMove = () => github.commitElsewhere({ [SOUP]: JSON.stringify(theirs) });
  const response = await declare(contains('fish', true));
  const entries = ['celery', 'milk', 'nuts', 'fish'];
  expect(await response.json()).toMatchObject({ entries });
  expect(github.json<Recipe>(SOUP)).toEqual({ ...theirs, contains: entries });
});

test('saying what it suits never declares what it contains', async () => {
  const silent = { ...soup };
  Reflect.deleteProperty(silent, 'contains');
  await github.commitElsewhere({ [SOUP]: JSON.stringify(silent) });
  expect((await declare({ list: 'diet', entry: 'vegan', on: true })).status).toBe(201);
  expect(github.json<Recipe>(SOUP)).toEqual({ ...silent, diet: ['vegetarian', 'vegan'] });
  expect((await declare(contains('nuts', false))).status).toBe(404);
  expect(github.json<Recipe>(SOUP)).not.toHaveProperty('contains');
});

test('the same thing is listed once, however it is written', async () => {
  expect((await declare(contains('Celery', true))).status).toBe(201);
  expect(github.json<Recipe>(SOUP).contains).toEqual(['celery', 'milk']);
});

test('a person says they have checked for an allergen, and can take it back', async () => {
  const checked = { list: 'checkedFree', entry: 'gluten', seen: whatIsChecked(soup) };
  expect((await declare({ ...checked, on: true })).status).toBe(201);
  expect(github.json<Recipe>(SOUP)).toEqual({ ...soup, checkedFree: ['gluten'] });
  expect((await declare({ ...checked, entry: 'Gluten', on: false })).status).toBe(201);
  expect(github.json<Recipe>(SOUP).checkedFree).toEqual([]);
});

test('a check is refused if the recipe says something the person has not seen', async () => {
  const added = { id: 'cube', item: 'stock cube' };
  const theirs = { ...soup, ingredients: [...soup.ingredients, added] };
  github.beforeMove = () => github.commitElsewhere({ [SOUP]: JSON.stringify(theirs) });
  const checked = { list: 'checkedFree', entry: 'gluten', on: true };
  expect((await declare({ ...checked, seen: whatIsChecked(soup) })).status).toBe(409);
  expect((await declare(checked)).status).toBe(422);
  expect(github.json<Recipe>(SOUP)).toEqual(theirs);
});

test('a food whose name says it has the allergen has to be named to be cleared', async () => {
  const added = { id: 'flour', item: 'plain flour' };
  const floury = { ...soup, ingredients: [...soup.ingredients, added] };
  await github.commitElsewhere({ [SOUP]: JSON.stringify(floury) });
  const checked = { list: 'checkedFree', on: true, seen: whatIsChecked(floury) };
  const response = await declare({ ...checked, entry: 'gluten' });
  expect(response.status).toBe(422);
  expect(await response.text()).toContain('plain flour');
  expect((await declare({ ...checked, entry: 'moonlight' })).status).toBe(422);
  expect(github.json<Recipe>(SOUP)).toEqual(floury);
  const gluten = { ...checked, entry: 'gluten', foods: ['plain flour', 'not in it'] };
  expect((await declare(gluten)).status).toBe(201);
  expect(github.json<Recipe>(SOUP)).toEqual({
    ...{ ...floury, checkedFree: ['gluten'] },
    checkedFoods: [{ allergen: 'gluten', food: 'plain flour' }],
  });
  expect((await declare({ list: 'checkedFree', entry: 'gluten', on: false })).status).toBe(201);
  expect(github.json<Recipe>(SOUP)).toEqual({ ...floury, checkedFree: [] });
});

test('nothing said, or about no recipe, is refused', async () => {
  const { head } = github;
  expect((await declare({})).status).toBe(422);
  expect((await declare(contains(' ', true))).status).toBe(422);
  expect((await declare(contains('nuts', true), 'none')).status).toBe(404);
  expect(github.head).toBe(head);
});
