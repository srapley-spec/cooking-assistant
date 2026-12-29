import { expect, test } from 'vitest';
import type { Recipe } from '../types.ts';
import { recipesUsing } from './recipes-using.ts';

const recipe = (id: string, ...items: string[]) =>
  ({ id, name: id, ingredients: items.map((item) => ({ item })) }) as unknown as Recipe;
const recipes = {
  pie: recipe('pie', 'frozen peas', 'salt'),
  broth: recipe('broth', 'fresh chicken stock'),
  hummus: recipe('hummus', 'chickpeas'),
  sauce: recipe('sauce', 'cream'),
  tart: recipe('tart', 'pears'),
  beef: recipe('beef', 'beef'),
};
const using = (name: string, over = {}) =>
  recipesUsing({ name, kind: null, unsure: false, ...over }, recipes).map((one) => one.recipe.id);

test.each([
  ['Peas', ['pie']],
  ['Chicken stock', ['broth']],
  ['Ice cream', []],
  ['Raspberries', []],
])('%s is used by %j', (name, ids) => expect(using(name)).toEqual(ids));

test('no recipe is offered for a cooked meal, or for something nobody is sure of', () => {
  expect(using('Beef', { kind: 'cooked-meal' })).toEqual([]);
  expect(using('Peas', { unsure: true })).toEqual([]);
});
