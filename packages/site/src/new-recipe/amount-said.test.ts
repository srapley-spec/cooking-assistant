import { expect, test } from 'vitest';
import { amountSaid } from './amount-said.ts';

test.each([
  ['A recipe for 5 ripe bananas', { have: { item: 'ripe bananas', quantity: 5 } }],
  ['Banana bread with five bananas, please', { have: { item: 'bananas', quantity: 5 } }],
  ['I have 1.5kg of beef and two hours', { have: { item: 'beef', quantity: 1.5, unit: 'kg' } }],
  ['use up 800 g chicken thighs', { have: { item: 'chicken thighs', quantity: 800, unit: 'g' } }],
  ['A chicken traybake for four, in under an hour.', { people: 4 }],
  ['Something for 6 people with leeks', { people: 6 }],
  [
    'Curry for 4 with 500g chicken',
    { people: 4, have: { item: 'chicken', quantity: 500, unit: 'g' } },
  ],
  ['A stew in 40 minutes, in 2 pans', {}],
  ['Leeks, bacon and half a tub of cream to use up.', {}],
])('"%s"', (text, found) => {
  expect(amountSaid([text])).toEqual(found);
});

test('what was said last wins', () => {
  expect(amountSaid(['Use 5 bananas', 'No oven', 'Only 3 bananas now'])).toEqual({
    have: { item: 'bananas', quantity: 3 },
  });
});
