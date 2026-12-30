import { expect, test } from 'vitest';
import settings from '../config/recipes.json';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { lookOf, toneOf } from './dish-look.ts';
import { withPhotos } from './use-dish-pictures.ts';

const typeOfMeal = Array.from({ length: settings.dishTones + 1 }, (_, at) => `Type ${at}`);
const catalogue: Catalogue = {
  ...{ v: 1, recipes: {}, menus: {}, cooks: [] },
  categories: { v: 1, typeOfMeal, timeOfYear: [] },
};
const photo = (id: string) => ({ id, url: `/photos/${id}`, small: `/photos/${id}?size=small` });
const soup = { id: 'soup', typeOfMeal: ['Type 1', 'Type 0'] };

test('each type of meal has a colour of its own, and round again once they are used up', () => {
  const tones = typeOfMeal.map((name) => toneOf(catalogue, { typeOfMeal: [name] }));
  expect(tones).toEqual([1, 2, 3, 4, 5, 6, 1]);
  expect(new Set(tones.slice(0, -1)).size).toBe(settings.dishTones);
});

test('a dish filed under several has the colour of the first, and one under none has none', () => {
  expect(toneOf(catalogue, soup)).toBe(2);
  expect(toneOf(catalogue, {})).toBeNull();
  expect(toneOf(catalogue, { typeOfMeal: ['Not on the list'] })).toBeNull();
});

test('the newest photo is the picture, and the one before it once that is deleted', () => {
  expect(lookOf(catalogue, soup).photo).toBeNull();
  const first = withPhotos(catalogue, 'soup', (all) => [photo('old'), ...all]);
  const both = withPhotos(first, 'soup', (all) => [photo('new'), ...all]);
  expect(lookOf(both, soup)).toEqual({ photo: photo('new'), tone: 2 });
  expect(lookOf(both, { id: 'stew' }).photo).toBeNull();
  const left = withPhotos(both, 'soup', (all) => all.filter(({ id }) => id !== 'new'));
  expect(lookOf(left, soup).photo).toEqual(photo('old'));
});
