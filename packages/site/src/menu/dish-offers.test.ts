import { expect, test } from 'vitest';
import { categories, recipes } from '../../../../tests/fixtures/index.ts';
import type { Catalogue } from '../catalogue/catalogue.ts';
import settings from '../config/menu-editor.json';
import { dishesOnCourse, dishOffers, typeForCourse } from './dish-offers.ts';

const { 'example-soup': soup, 'example-butter': butter } = recipes;
if (!soup || !butter) throw new Error('the examples have a soup and a butter');
const pudding = { ...soup, id: 'example-tart', name: 'Example tart', typeOfMeal: ['Puddings'] };
const catalogue: Catalogue = {
  v: 1,
  recipes: { ...recipes, [pudding.id]: pudding },
  menus: {},
  cooks: [],
  categories: { ...categories, typeOfMeal: [...categories.typeOfMeal, 'Puddings'] },
};
const all = { text: '', typeOfMeal: '' };
const names = (text: string, typeOfMeal: string, onMenu: string[] = []) =>
  dishOffers(catalogue, onMenu, { text, typeOfMeal }).offers.map(({ name }) => name);

test('a course named after a type of meal starts with those, however it is written', () => {
  expect(typeForCourse(catalogue, 'puddings')).toBe('Puddings');
  expect(typeForCourse(catalogue, 'Main')).toBe('');
  expect(names('', 'Puddings')).toEqual(['Example tart']);
});

test('any recipe can go on a menu, a part of another included', () => {
  expect(names('', '')).toHaveLength(Object.keys(catalogue.recipes).length);
  expect(names('butter', '')).toContain(butter.name);
});

test('what is on the menu already is said and not offered again', () => {
  const found = dishOffers(catalogue, [pudding.id], { text: '', typeOfMeal: 'Puddings' });
  expect(found).toMatchObject({
    offers: [],
    note: null,
    alreadyOn: 'Already on this menu: Example tart.',
  });
  expect(dishOffers(catalogue, [pudding.id], all).alreadyOn).toBeNull();
  expect(dishOffers(catalogue, Object.keys(catalogue.recipes), all).alreadyOn).not.toBeNull();
  expect(dishOffers(catalogue, [], { ...all, text: 'nothing like it' }).note).toBe(
    'Nothing matches.',
  );
});

test('only so many are offered at once, and it says how many more there are', () => {
  const many = Object.fromEntries(
    Array.from({ length: settings.dishesOffered + 3 }, (_, n) => [
      `soup-${n}`,
      { ...soup, id: `soup-${n}` },
    ]),
  );
  const { offers, note } = dishOffers({ ...catalogue, recipes: many }, [], all);
  expect(offers).toHaveLength(settings.dishesOffered);
  expect(note).toMatch(/^3 more\./);
});

test('what is known of allergens is said of each, and what silence means', () => {
  const gluten = { ...soup, contains: ['gluten'] };
  const { offers, unsaid } = dishOffers(
    { ...catalogue, recipes: { [soup.id]: gluten, [pudding.id]: { ...pudding, contains: [] } } },
    [],
    all,
  );
  expect(offers.find(({ id }) => id === soup.id)?.allergens).toBe('Contains gluten');
  expect(unsaid).toContain('nobody has checked');
});

test('a dish whose recipe is gone is still there to take off', () => {
  const course = { id: 'main', name: 'Main', dishes: [soup.id, 'gone'] };
  expect(dishesOnCourse(course, catalogue).map(({ name }) => name)).toEqual([
    soup.name,
    'gone (this recipe is missing)',
  ]);
});
