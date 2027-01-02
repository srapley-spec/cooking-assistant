import { howMuchToAsk, type Plan, type SavedPlan } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { recipe, timer } from '../../../../tests/fixtures/invent.ts';
import {
  answerInWords,
  answerOf,
  pickedFirst,
  resized,
  resultOf,
  sizeOf,
  withIngredient,
} from './how-much-view.ts';

const loaf = recipe('loaf', [timer('bake', 60, { equipment: 'loaf-tin' })], {
  ...{ serves: 10, keyIngredient: 'bananas' },
  ingredients: [
    { id: 'flour', item: 'flour', quantity: 300, unit: 'g' },
    { id: 'bananas', item: 'bananas', quantity: 5 },
    { id: 'salt', item: 'salt', amount: 'a pinch' },
  ],
});
const options = ['soft', 'crisp'].map((id) => ({ id, label: id }));
const greens = recipe('greens', [timer('steam', 5)], {
  ...{ serves: 4, choices: [{ id: 'how', label: 'How', split: true, options }] },
  ingredients: [{ id: 'beans', item: 'beans', quantity: 400, unit: 'g' }],
});
const chicken = recipe(
  'chicken',
  [
    timer('roast', 60, {
      kind: 'probe',
      probes: [{ place: 'thigh', food: 'poultry', target: 75 }],
    }),
  ],
  { ingredients: [{ id: 'bird', item: 'chicken', quantity: 1.8, unit: 'kg' }] },
);
const library = { recipes: { loaf, greens, chicken }, menus: {} };

const saved = (dish: string, more: Partial<Plan> = {}): SavedPlan => ({
  ...{ revision: 3, coming: null },
  plan: {
    ...{ v: 1, id: 'p', name: dish, date: '2031-01-05', kitchen: 'home', headCount: 4 },
    courses: [{ id: 'main', name: 'Main', serveAt: '2031-01-05T18:30:00+00:00', dishes: [dish] }],
    ...more,
  },
});
function ask(plan: Plan) {
  const [question] = howMuchToAsk(plan, library.recipes);
  if (!question) throw new Error('there is something to ask');
  return question;
}

test('a loaf starts from its bananas as written, and the flour can be picked instead', () => {
  const question = ask(saved('loaf').plan);
  const picked = pickedFirst(question, 4);
  expect(picked).toEqual({ by: 'ingredient', ingredient: 'bananas', quantity: '5', people: 4 });
  expect(withIngredient(question, picked, 'flour')).toMatchObject({ quantity: '300' });
});

test.each(['', '0', 'some', '-2'])('"%s" is no amount', (quantity) => {
  const question = ask(saved('loaf').plan);
  const picked = { by: 'ingredient' as const, ingredient: 'bananas', quantity, people: 2 };
  expect(answerOf(question, picked)).toBeNull();
});

test('what is typed is what the whole dish follows, and what the meal keeps', () => {
  const meal = saved('loaf');
  const question = ask(meal.plan);
  const size = sizeOf(question, { ...pickedFirst(question, 4), quantity: '2,5' });
  const plan = size && resized(meal, library, size);
  expect(plan && resultOf(plan, library.recipes)).toMatchObject({
    uses: 'That is 150g flour and 2½ bananas.',
    warnings: [expect.stringMatching(/smaller one/)],
  });
  expect(plan && answerInWords(ask(plan), plan)).toBe('Made from 2½ bananas.');
});

test('with more people, a split choice is counted again, so the meal still adds up', () => {
  const meal = saved('greens', { choices: { greens: { how: { soft: 1, crisp: 3 } } } });
  const question = ask(meal.plan);
  const size = sizeOf(question, pickedFirst(question, 2), 2);
  const plan = size && resized(meal, library, size);
  expect(plan).toMatchObject({ headCount: 2, choices: { greens: { how: { soft: 0, crisp: 2 } } } });
  expect(plan && resultOf(plan, library.recipes)?.uses).toBe('That is 200g beans.');
  expect(plan && answerInWords(ask(plan), plan)).toBe('Made for the 2 people eating.');
});

test('where people were named, a number does not replace them', () => {
  const meal = { ...saved('greens'), coming: { ids: ['one'], others: 3 } };
  const size = { answers: { greens: { by: 'people' as const } }, people: 9 };
  expect(resized(meal, library, size).headCount).toBe(4);
});

test('food with a safe temperature can be sized here too, without the table to check it by', () => {
  const meal = saved('chicken', { headCount: 3 });
  expect(resultOf(meal.plan, library.recipes)?.uses).toBe('That is 0.9kg chicken.');
});

test('half the batches start from half of any ingredient, and the answer says its unit', () => {
  const fry = timer('fry', 5, { repeat: { times: 4 } });
  const cakes = { ...loaf, id: 'cakes', steps: [fry] };
  const all = { cakes };
  const { plan } = saved('cakes', {
    adaptations: [{ recipe: 'cakes', path: 'steps/fry/repeat/times', value: 2, reason: 'Fewer.' }],
  });
  const [question] = howMuchToAsk(plan, all);
  if (!question) throw new Error('there is something to ask');
  const flour = withIngredient(question, pickedFirst(question, 4), 'flour');
  expect(pickedFirst(question, 4).quantity).toBe('2.5');
  expect(answerOf(question, flour)).toEqual({
    ...{ by: 'ingredient', ingredient: 'flour', quantity: 150, unit: 'g' },
  });
});
