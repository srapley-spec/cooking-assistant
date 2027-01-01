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
  ['5 ripe bananas and 2 eggs', { have: { item: 'ripe bananas', quantity: 5 } }],
  ['A recipe for 5 bananas', { have: { item: 'bananas', quantity: 5 } }],
  [
    'Something with 2 chicken breasts for 3',
    { people: 3, have: { item: 'chicken breasts', quantity: 2 } },
  ],
  ['Dinner for 2 adults and 1 toddler', { people: 3 }],
  ['For 4: 2 adults and 2 kids', { people: 4 }],
  ['dinner for 6 friends', { people: 6 }],
  ['something for 4 kids', { people: 4 }],
  ['pasta for 3 tonight', { people: 3 }],
  ['curry for 4 tomorrow', { people: 4 }],
  ['3 courses for 8', { people: 8 }],
  ['4 portions of curry', { people: 4 }],
  ['ready by 7 pm', {}],
  ['in the oven for 2 hours', {}],
  ['2 x 400g tins of tomatoes', {}],
  ['bread with 1,200g flour', {}],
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
