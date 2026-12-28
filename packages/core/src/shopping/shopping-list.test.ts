import { expect, test } from 'vitest';
import { plan, recipes } from '../../../../tests/fixtures/index.ts';
import { recipe, timer } from '../../../../tests/fixtures/invent.ts';
import type { Ingredient, Plan, Recipe } from '../types.ts';
import { writeAmount } from './quantity.ts';
import { shoppingList } from './shopping-list.ts';

const linesOf = (thePlan: Plan, all = recipes) => {
  const result = shoppingList(thePlan, all);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.lines;
};

/** The list for dishes with these ingredients, each serving the six who are eating. */
const listOf = (...dishes: Ingredient[][]) => {
  const made: Recipe[] = dishes.map((ingredients, index) =>
    recipe(`dish-${index}`, [timer('cook', 5)], { ingredients }),
  );
  const course = { id: 'c', name: 'C', serveAt: '2031-01-05T12:00:00Z' };
  return linesOf(
    {
      v: 1,
      id: 'p',
      date: '2031-01-05',
      kitchen: 'home',
      headCount: 6,
      courses: [{ ...course, dishes: made.map(({ id }) => id) }],
    },
    Object.fromEntries(made.map((item) => [item.id, item])),
  );
};
const butter = (quantity: number, unit?: string): Ingredient => ({
  id: 'butter',
  item: 'Butter',
  quantity,
  ...(unit ? { unit } : {}),
});

test('the whole plan becomes one list, scaled, in the order it is asked for', () => {
  expect(linesOf(plan).map(({ text }) => text)).toEqual([
    '4.5 leeks',
    '1700 ml stock',
    '100 g butter',
    '2 tbsp chopped herbs',
    '2.5 kg bird',
    'salt, to taste',
    '600 g carrots',
    '400 g flour',
    '12 eggs',
    '600 ml milk',
    'dripping, about 1 tsp per well',
  ]);
});

test('the same item in the same unit is one line, however it is written', () => {
  const [line, ...rest] = listOf([butter(100, 'g')], [{ ...butter(50, 'g'), item: ' butter' }]);
  expect(rest).toEqual([]);
  expect(line).toMatchObject({
    id: 'butter-g',
    text: '150 g Butter',
    quantity: 150,
    recipeIds: ['dish-0', 'dish-1'],
  });
});

test('different units, counts and unmeasured amounts stay apart', () => {
  const some = (amount: string): Ingredient => ({ id: 'butter', item: 'butter', amount });
  const lines = listOf(
    [butter(100, 'g')],
    [butter(1, 'tbsp')],
    [butter(1)],
    [some('a knob')],
    [some('to fry')],
  );
  expect(lines.map(({ id }) => id)).toEqual([
    'butter-g',
    'butter-tbsp',
    'butter-count',
    'butter-some',
  ]);
  expect(lines[3]?.text).toBe('butter, a knob, to fry');
});

test('a line keeps its id when the numbers change', () => {
  const ids = (headCount: number) =>
    linesOf({ ...plan, choices: {}, headCount }).map(({ id }) => id);
  expect(ids(9)).toEqual(ids(6));
});

test('a line is optional only if every recipe can do without it', () => {
  const optional = { ...butter(1, 'g'), optional: true };
  expect(listOf([optional], [butter(1, 'g')])[0]?.optional).toBe(false);
  expect(listOf([optional], [optional])[0]?.optional).toBe(true);
});

test('an adaptation changes the list, and a plan that cannot be made has none', () => {
  const adaptations = (path: string, value: unknown) => [
    { recipe: 'example-soup', path, value, reason: 'Invented' },
  ];
  const more = linesOf({ ...plan, adaptations: adaptations('ingredients/leeks/quantity', 6) });
  expect(more[0]?.text).toBe('9 leeks');
  const none = linesOf({ ...plan, adaptations: adaptations('steps/chop/uses', null) });
  expect(none).toHaveLength(11);
  expect(shoppingList({ ...plan, adaptations: adaptations('steps/gone', null) }, recipes).ok).toBe(
    false,
  );
});

test('from ten up, what is counted is rounded up and what is measured to the nearest', () => {
  const write = (quantity: number, unit?: string) => writeAmount({ item: 'x', quantity, unit });
  expect(write(11.25)).toBe('12 x');
  expect(write(11.25, 'g')).toBe('11 g x');
  expect(write(11.000000001)).toBe('11 x');
  expect(write(6.75)).toBe('6.75 x');
});
