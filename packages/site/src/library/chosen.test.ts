import { expect, test } from 'vitest';
import { chosenIn } from './chosen.ts';
import { readFilters } from './filters.ts';

const labels = (query: string) => chosenIn(readFilters(query)).map(({ label }) => label);

test('what is chosen behind the Filter button is said, and what is always in view is not', () => {
  expect(labels('')).toEqual([]);
  expect(labels('?text=leeks&meal=Lunch&as=cards')).toEqual([]);
  expect(labels('?cooked=no&season=Winter&allergens=gluten-free&view=parts')).toEqual([
    'Not cooked yet',
    'Winter',
    'Gluten-free',
    'All parts',
  ]);
  expect(labels('?cooked=yes&allergens=gluten-unchecked')).toEqual([
    'Cooked',
    'Not checked for gluten',
  ]);
});

test('each can be taken away by itself, until nothing is left', () => {
  let filters = readFilters('?cooked=no&season=Winter&allergens=gluten-free&view=parts&text=leeks');
  for (let left = 4; left > 0; left -= 1) {
    const [first] = chosenIn(filters);
    filters = { ...filters, ...first?.without };
    expect(chosenIn(filters)).toHaveLength(left - 1);
  }
  expect(filters.text).toBe('leeks');
});
