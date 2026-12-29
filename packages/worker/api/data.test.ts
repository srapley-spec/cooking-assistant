import type { Categories, Menu, Recipe } from '@cooking-assistant/core';
import { beforeEach, expect, test } from 'vitest';
import { menu, recipes } from '../../../tests/fixtures/index.ts';
import privacyRules from '../../../tools/config/privacy.json';
import { call, freshStore, signIn } from '../test/app.ts';
import { fakeGitHub, type FakeGitHub } from '../test/github.ts';

let github: FakeGitHub;
let token: string;
beforeEach(async () => {
  github = await fakeGitHub();
  await freshStore();
  ({ token } = await signIn());
});

const { 'example-soup': soup = {} as Recipe, 'example-roast': roast = {} as Recipe } = recipes;
const send = (method: string, path: string, body: unknown) => call(method, path, { token, body });
const detailsOf = async (response: Response) =>
  (await response.json<{ error: { details: { path: string; message: string }[] } }>()).error
    .details;

test('a new recipe is one commit that says what and who', async () => {
  const response = await send('POST', '/recipes', { ...soup, id: 'new-soup', name: 'New soup' });
  expect(response.status).toBe(201);
  expect(await response.json()).toMatchObject({ v: 1, id: 'new-soup', commit: github.head });
  expect(github.json<Recipe>('recipes/new-soup.json').name).toBe('New soup');
  expect(github.message()).toBe('Add recipe: New soup');
});

test('what was just saved is in the library at once, with everything already there', async () => {
  await send('POST', '/recipes', { ...soup, id: 'new-soup', name: 'New soup' });
  const response = await call('GET', '/library', { token });
  const { recipes: stored, menus } = await response.json<{
    recipes: Record<string, Recipe>;
    menus: Record<string, Menu>;
  }>();
  expect(stored['new-soup']?.name).toBe('New soup');
  expect(stored['example-soup']?.name).toBe(soup.name);
  expect(menus[menu.id]?.name).toBe(menu.name);
  expect((await call('GET', '/library')).status).toBe(401);
});

test('a name just added to the lists is in the library at once', async () => {
  await send('PUT', '/recipes/example-soup/filing', { typeOfMeal: ['Picnic'], timeOfYear: [] });
  const response = await call('GET', '/library', { token });
  const { categories } = await response.json<{ categories: Categories }>();
  expect(categories.typeOfMeal).toContain('Picnic');
});

test('what was just saved can be changed at once, and nothing else is touched', async () => {
  await send('POST', '/recipes', { ...soup, id: 'new-soup' });
  const before = github.files();
  const response = await send('PUT', '/recipes/new-soup', { ...soup, id: 'new-soup', serves: 8 });
  expect(response.status).toBe(201);
  expect(github.json<Recipe>('recipes/new-soup.json').serves).toBe(8);
  const changed = Object.entries(github.files()).filter(([path, blob]) => before[path] !== blob);
  expect(changed.map(([path]) => path)).toEqual(['recipes/new-soup.json']);
});

test('a recipe is never replaced by a new one, nor changed under another id', async () => {
  expect((await send('POST', '/recipes', soup)).status).toBe(409);
  expect((await send('PUT', '/recipes/example-soup', { ...soup, id: 'other' })).status).toBe(422);
  expect((await send('PUT', '/recipes/gone', { ...soup, id: 'gone' })).status).toBe(404);
});

const withProbe = (probe: object): Recipe => ({
  ...roast,
  id: 'new-roast',
  steps: roast.steps.map((step) =>
    step.id === 'roast'
      ? { ...step, allProbes: false, probes: [{ place: 'middle', ...probe }] }
      : step,
  ),
});

test.each([
  ['below the food’s minimum', { food: 'example-bird', target: 65 }, 'below the safe minimum'],
  ['in a food nobody has listed', { food: 'mystery', target: 90 }, 'food-safety table'],
  ['below its own minimum', { safeMinimum: 70, target: 60 }, 'below the safe minimum'],
])('a probe target %s is refused', async (_, probe, message) => {
  const response = await send('POST', '/recipes', withProbe(probe));
  expect(response.status).toBe(422);
  expect((await detailsOf(response))[0]?.message).toContain(message);
  expect(github.files()).not.toHaveProperty(['recipes/new-roast.json']);
});

test('a part that does not exist is refused', async () => {
  const response = await send('POST', '/recipes', {
    ...soup,
    id: 'x',
    parts: [{ recipe: 'gone' }],
  });
  expect(response.status).toBe(422);
});

test('changing a part cannot break a dish that uses it', async () => {
  const { 'example-butter': butter = {} as Recipe } = recipes;
  const steps = butter.steps.map((step) => ({ ...step, id: `other-${step.id}` }));
  const response = await send('PUT', '/recipes/example-butter', { ...butter, steps });
  expect(response.status).toBe(422);
  expect((await detailsOf(response))[0]?.path).toMatch(/^used-in\/example-roast/);
});

test('an equipment make or a private field never reaches the public repository', async () => {
  const [make = ''] = privacyRules.equipmentMakes;
  const named = { ...soup, id: 'x', summary: `Made in the ${make}.` };
  const response = await send('POST', '/recipes', named);
  expect(await detailsOf(response)).toEqual([
    { path: 'summary', message: `names an equipment make: ${make}` },
  ]);
  expect((await send('POST', '/recipes', { ...soup, id: 'x', needs: [] })).status).toBe(422);
});

test('what an ingredient must be without is asked for in its name, where shopping sees it', async () => {
  const bread = { id: 'bread', item: 'bread', quantity: 1 };
  const having = (one: object) => ({
    ...{ ...soup, id: 'x' },
    ingredients: [...soup.ingredients, one],
  });
  const response = await send('POST', '/recipes', having({ ...bread, note: 'gluten-free' }));
  expect(response.status).toBe(422);
  const at = `ingredients/${soup.ingredients.length}/note`;
  expect((await detailsOf(response)).map(({ path }) => path)).toEqual([at]);
  const named = await send('POST', '/recipes', having({ ...bread, item: 'gluten-free bread' }));
  expect(named.status).toBe(201);
});

test('a menu that names an equipment make is refused too', async () => {
  const [make = ''] = privacyRules.equipmentMakes;
  const response = await send('POST', '/menus', { ...menu, id: 'x', name: `Lunch, ${make}` });
  expect(await detailsOf(response)).toEqual([
    { path: 'name', message: `names an equipment make: ${make}` },
  ]);
});

test('when somebody else commits first, it checks again and saves on top', async () => {
  github.beforeMove = () => github.commitElsewhere({ 'recipes/theirs.json': JSON.stringify(soup) });
  expect((await send('POST', '/recipes', { ...soup, id: 'mine' })).status).toBe(201);
  expect(Object.keys(github.files())).toEqual(
    expect.arrayContaining(['recipes/theirs.json', 'recipes/mine.json']),
  );
});

test('when the same recipe gets in first, it is not overwritten', async () => {
  const theirs = JSON.stringify({ ...soup, id: 'mine', name: 'Theirs' });
  github.beforeMove = () => github.commitElsewhere({ 'recipes/mine.json': theirs });
  expect((await send('POST', '/recipes', { ...soup, id: 'mine' })).status).toBe(409);
  expect(github.json<Recipe>('recipes/mine.json').name).toBe('Theirs');
});

test('when GitHub is down nothing is said to be saved', async () => {
  github.isDown = true;
  expect((await send('POST', '/recipes', { ...soup, id: 'mine' })).status).toBe(503);
});

test('menus are saved the same way, and only name recipes that exist', async () => {
  const added = { ...menu, id: 'new-menu', name: 'New menu' };
  expect((await send('POST', '/menus', added)).status).toBe(201);
  expect(github.json<Menu>('menus/new-menu.json').name).toBe('New menu');
  const courses = [{ id: 'c', name: 'C', dishes: ['gone'] }];
  expect((await send('PUT', '/menus/new-menu', { ...added, courses })).status).toBe(422);
});
