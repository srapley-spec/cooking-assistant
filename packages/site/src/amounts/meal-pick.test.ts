import { howMuchToAsk, type Plan } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { recipe, timer } from '../../../../tests/fixtures/invent.ts';
import { resized, resultOf } from './how-much-view.ts';
import { mealInWords, mealPickedFirst, onlyWith, sizeOfMeal, withPicked } from './meal-pick.ts';

const loaf = recipe('loaf', [timer('bake', 60, { equipment: 'loaf-tin' })], {
  ...{ serves: 10, keyIngredient: 'bananas' },
  ingredients: [{ id: 'bananas', item: 'bananas', quantity: 5 }],
});
const stew = recipe('stew', [timer('simmer', 60)], {
  serves: 4,
  ingredients: [{ id: 'beef', item: 'beef', quantity: 800, unit: 'g' }],
});
const water = recipe('water', [], { ingredients: [] });
const recipes = { loaf, stew, water };
const serveAt = '2031-01-05T18:30:00+00:00';
const plan: Plan = {
  ...{ v: 1, id: 'p', name: 'Sunday', date: '2031-01-05', kitchen: 'home', headCount: 2 },
  courses: [
    { id: 'main', name: 'Main', serveAt, dishes: ['stew', 'water'] },
    { id: 'after', name: 'After', serveAt, dishes: ['loaf'] },
  ],
};
const meal = { ...{ revision: 1, coming: null }, plan };
const questions = howMuchToAsk(plan, recipes);
const first = mealPickedFirst(questions, 2);
const sizedBy = (picked: typeof first) => {
  const size = sizeOfMeal(questions, picked);
  if (!size) throw new Error('every dish has an answer');
  return resized(meal, { recipes, menus: {} }, size);
};
const usesOf = (made: Plan, dish: string) => resultOf(onlyWith(made, dish), recipes)?.uses;

test('agreeing once answers for every dish: who is eating, and a cake as it is written', () => {
  const made = sizedBy(first);
  expect(made.amounts).toEqual({
    stew: { by: 'people' },
    loaf: { by: 'ingredient', ingredient: 'bananas', quantity: 5 },
  });
  expect(usesOf(made, 'stew')).toBe('That is 400g beef.');
  expect(usesOf(made, 'loaf')).toBe('That is 5 bananas.');
  expect(mealInWords(howMuchToAsk(made, recipes), made)).toEqual([
    'Made for the 2 people eating.',
    'loaf: made from 5 bananas.',
  ]);
});

test('one dish can go by what there is, and the others still go by who is eating', () => {
  const stewed = { ...first['stew'], by: 'ingredient', ingredient: 'beef', quantity: '600' };
  const more = withPicked(first, 'stew', { ...stewed, people: 3 } as (typeof first)[string]);
  const made = sizedBy(more);
  expect(made.headCount).toBe(3);
  expect(usesOf(made, 'stew')).toBe('That is 600g beef.');
  expect(usesOf(made, 'loaf')).toBe('That is 5 bananas.');
});

test('one dish with no amount leaves the whole meal unanswered', () => {
  const [, loafs] = [first['stew'], first['loaf']];
  if (!loafs) throw new Error('the loaf is asked about');
  expect(sizeOfMeal(questions, withPicked(first, 'loaf', { ...loafs, quantity: '' }))).toBeNull();
  const half: Plan = { ...plan, amounts: { stew: { by: 'people' } } };
  expect(mealInWords(howMuchToAsk(half, recipes), half)).toBeNull();
});
