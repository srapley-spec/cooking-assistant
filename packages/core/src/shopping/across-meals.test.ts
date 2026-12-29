import { expect, test } from 'vitest';
import { buyingProgress, shoppingAcross, type MealLine } from './across-meals.ts';
import { writeAmount } from './quantity.ts';

const line = (quantity: number | undefined, more: Partial<MealLine> = {}): MealLine => ({
  id: 'butter-g',
  text: writeAmount({ item: 'butter', quantity, unit: 'g' }),
  item: 'butter',
  ...(quantity === undefined ? {} : { quantity, unit: 'g' }),
  amounts: [],
  optional: false,
  recipeIds: ['cake'],
  dishIds: ['cake'],
  have: false,
  sent: null,
  ...more,
});
const saturday = (...lines: MealLine[]) => ({ plan: 'saturday', lines });
const sunday = (...lines: MealLine[]) => ({ plan: 'sunday', lines });
const only = (...meals: Parameters<typeof shoppingAcross>[0]) => {
  const [first, ...rest] = shoppingAcross(meals);
  expect(rest).toEqual([]);
  if (!first) throw new Error('there is no line');
  return first;
};

test('two meals that need the same thing share a line, which says what each wants', () => {
  expect(only(saturday(line(100)), sunday(line(50)))).toMatchObject({
    text: '150 g butter',
    quantity: 150,
    state: 'to-buy',
    toSend: '150 g butter',
    meals: [
      { plan: 'saturday', text: '100 g butter', quantity: 100, state: 'to-buy', grownFrom: null },
      { plan: 'sunday', text: '50 g butter', quantity: 50, state: 'to-buy', grownFrom: null },
    ],
  });
});

test('different things and different units stay apart, in the order they are asked for', () => {
  const eggs = line(6, { id: 'eggs-count', item: 'eggs' });
  const lines = shoppingAcross([saturday(line(100)), sunday(eggs, line(50))]);
  expect(lines.map(({ id }) => id)).toEqual(['butter-g', 'eggs-count']);
});

test('what is in the house for one meal is not bought for it again', () => {
  const half = only(saturday(line(100, { have: true })), sunday(line(50)));
  expect(half).toMatchObject({ text: '50 g butter', state: 'to-buy', toSend: '50 g butter' });
  const all = only(saturday(line(100, { have: true })), sunday(line(50, { have: true })));
  expect(all).toMatchObject({ text: '150 g butter', state: 'have', toSend: null });
});

test('only what has not been sent is sent', () => {
  const sent = line(100, { sent: { quantity: 100 } });
  expect(only(saturday(sent))).toMatchObject({ state: 'sent', toSend: null });
  expect(only(saturday(sent), sunday(line(50)))).toMatchObject({
    text: '150 g butter',
    state: 'to-buy',
    toSend: '50 g butter',
  });
});

test('a meal that grows after sending needs only the difference, and says so', () => {
  const grown = only(saturday(line(160, { sent: { quantity: 100 } })));
  expect(grown).toMatchObject({ text: '160 g butter', state: 'to-buy', toSend: '60 g butter' });
  expect(grown.meals[0]?.grownFrom).toBe('100 g butter');
  const shrunk = only(saturday(line(80, { sent: { quantity: 100 } })));
  expect(shrunk).toMatchObject({ state: 'sent', toSend: null });
  expect(shrunk.meals[0]?.grownFrom).toBeNull();
});

test('something with no number is sent once for each meal', () => {
  const salt = (sent: MealLine['sent']) =>
    line(undefined, { id: 'salt-some', item: 'salt', amounts: ['to taste'], sent });
  expect(only(saturday(salt({ quantity: null })))).toMatchObject({ state: 'sent', toSend: null });
  const both = only(saturday(salt({ quantity: null })), sunday(salt(null)));
  expect(both).toMatchObject({ state: 'to-buy', toSend: 'salt, to taste' });
  expect(both).not.toHaveProperty('quantity');
  expect(both.meals[0]?.quantity).toBeNull();
});

test('it is optional only if every meal can do without it', () => {
  const optional = line(1, { optional: true });
  expect(only(saturday(optional), sunday(line(1))).optional).toBe(false);
  expect(only(saturday(optional), sunday(optional)).optional).toBe(true);
});

test('progress counts what is in the house apart from what is only on the list', () => {
  const sent = { quantity: 1 };
  const lines = [line(1), line(1, { sent }), line(1, { sent, have: true }), line(2, { sent })];
  expect(buyingProgress(lines)).toEqual({ total: 4, sent: 1, have: 1 });
  expect(buyingProgress([])).toEqual({ total: 0, sent: 0, have: 0 });
});
