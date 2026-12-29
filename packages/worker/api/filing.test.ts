import type { Categories, Menu, Recipe } from '@cooking-assistant/core';
import { beforeEach, expect, test } from 'vitest';
import { categories, menu, recipes } from '../../../tests/fixtures/index.ts';
import privacyRules from '../../../tools/config/privacy.json';
import { call, freshStore, signIn } from '../test/app.ts';
import { fakeGitHub, type FakeGitHub } from '../test/github.ts';

const LISTS = 'config/categories.json';
const SOUP = 'recipes/example-soup.json';
const { 'example-soup': soup = {} as Recipe } = recipes;

let github: FakeGitHub;
let token: string;
beforeEach(async () => {
  github = await fakeGitHub();
  await freshStore();
  ({ token } = await signIn());
});

const send = (method: string, path: string, body: unknown) => call(method, path, { token, body });
const file = (typeOfMeal: string[], timeOfYear: string[] = [], id = 'example-soup') =>
  send('PUT', `/recipes/${id}/filing`, { typeOfMeal, timeOfYear });

/** The files the last commits changed since `before`. */
const changedSince = (before: Record<string, string>) =>
  Object.entries(github.files())
    .filter(([path, blob]) => before[path] !== blob)
    .map(([path]) => path);

test('filing a recipe again changes where it is filed and nothing else', async () => {
  const before = github.files();
  expect((await file(['Dinner'], ['Winter'])).status).toBe(201);
  expect(github.json<Recipe>(SOUP)).toEqual({
    ...soup,
    typeOfMeal: ['Dinner'],
    timeOfYear: ['Winter'],
  });
  expect(changedSince(before)).toEqual([SOUP]);
  expect(github.message()).toBe(`File recipe: ${soup.name}\n\nConfirmed by: shared`);
});

test('filing keeps a change to the recipe that the screen had not seen', async () => {
  const theirs = JSON.stringify({ ...soup, serves: 9 });
  github.beforeMove = () => github.commitElsewhere({ [SOUP]: theirs });
  expect((await file(['Dinner'])).status).toBe(201);
  expect(github.json<Recipe>(SOUP)).toMatchObject({ serves: 9, typeOfMeal: ['Dinner'] });
});

test('a recipe can be taken off both lists', async () => {
  expect((await file([])).status).toBe(201);
  expect(github.json<Recipe>(SOUP)).not.toHaveProperty('typeOfMeal');
  expect(github.json<Recipe>(SOUP)).not.toHaveProperty('timeOfYear');
});

test('a new name joins the lists in the same commit, and a known one is written as it is there', async () => {
  const before = github.files();
  expect((await file(['dinner', 'Picnic'], ['Harvest'])).status).toBe(201);
  expect(changedSince(before).toSorted()).toEqual([LISTS, SOUP]);
  expect(github.json<Recipe>(SOUP)).toMatchObject({
    typeOfMeal: ['Dinner', 'Picnic'],
    timeOfYear: ['Harvest'],
  });
  expect(github.json<Categories>(LISTS)).toEqual({
    ...categories,
    typeOfMeal: [...categories.typeOfMeal, 'Picnic'],
    timeOfYear: [...categories.timeOfYear, { name: 'Harvest' }],
  });
});

test('names added by two people at once are both kept', async () => {
  const theirs = { ...categories, typeOfMeal: [...categories.typeOfMeal, 'Supper'] };
  github.beforeMove = () => github.commitElsewhere({ [LISTS]: JSON.stringify(theirs) });
  expect((await file(['Picnic'])).status).toBe(201);
  expect(github.json<Categories>(LISTS).typeOfMeal).toEqual([...theirs.typeOfMeal, 'Picnic']);
});

test('the first new name starts the lists from what is in use', async () => {
  await github.commitElsewhere({ [LISTS]: null });
  expect((await file(['Lunch', 'Picnic'])).status).toBe(201);
  const { typeOfMeal } = github.json<Categories>(LISTS);
  expect(typeOfMeal).toEqual(['Lunch', 'Picnic']);
});

test('lists with a mistake in them are never written over, and known names still work', async () => {
  const slip = JSON.stringify({
    ...categories,
    typeOfMeal: ['Batch cooking'],
    timeOfYear: [{ name: 'Bonfire', from: '11-1' }],
  });
  await github.commitElsewhere({ [LISTS]: slip });
  const response = await file(['Picnic']);
  expect(response.status).toBe(422);
  const { error } = await response.json<{ error: { details: { message: string }[] } }>();
  expect(error.details[0]?.message).toContain(LISTS);
  expect(github.json<Recipe>(SOUP)).toEqual(soup);
  expect((await file(['Lunch'])).status).toBe(201);
  expect(github.text(LISTS)).toBe(slip);
});

test('saving a recipe or a menu adds its new names too', async () => {
  await send('POST', '/recipes', { ...soup, id: 'new-soup', typeOfMeal: ['Picnic'] });
  await send('PUT', `/menus/${menu.id}`, { ...menu, timeOfYear: ['harvest'] });
  expect(github.json<Menu>(`menus/${menu.id}.json`).timeOfYear).toEqual(['harvest']);
  const { typeOfMeal, timeOfYear } = github.json<Categories>(LISTS);
  expect(typeOfMeal.at(-1)).toBe('Picnic');
  expect(timeOfYear.at(-1)).toEqual({ name: 'harvest' });
});

test('an equipment make cannot become a name on the lists', async () => {
  const before = github.files();
  const [make = ''] = privacyRules.equipmentMakes;
  expect((await file([`${make} dinners`])).status).toBe(422);
  expect(changedSince(before)).toEqual([]);
});

test('a recipe there is not cannot be filed', async () => {
  expect((await file(['Dinner'], [], 'gone')).status).toBe(404);
  expect((await file(['Dinner'], [], 'constructor')).status).toBe(404);
});
