import type { FrozenFor, StoredFrozenThing } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { goneText, keptFlags, keptRows } from './kept-text.ts';

const TODAY = '2031-01-04';
const lunch: FrozenFor = {
  ...{ plan: 'lunch', name: 'Example lunch', date: '2031-01-08' },
  ...{ quantity: 200, unit: 'g' },
};
const soup: FrozenFor = { ...lunch, plan: 'soup', name: '', date: TODAY, quantity: null };
const leeks = (...keptFor: FrozenFor[]): StoredFrozenThing => ({
  ...{ id: 'leeks', revision: 1, name: 'Leeks', amount: null, place: 'Top drawer', kind: null },
  ...{ frozen: null, bestBefore: null, unsure: false, keptFor },
});
const flag = (...kept: FrozenFor[]) => keptFlags(leeks(...kept), TODAY).map(({ text }) => text);

test('the flag says the day of one meal, or how many meals there are', () => {
  expect(flag()).toEqual([]);
  expect(flag(lunch)).toEqual(['Kept for a meal on Wednesday']);
  expect(flag(soup)).toEqual(['Kept for a meal today']);
  expect(flag(lunch, soup)).toEqual(['Kept for 2 meals']);
});

test('a meal is one row, with everything it keeps', () => {
  const rows = keptRows(leeks(lunch, { ...lunch, quantity: 2, unit: null }, soup), TODAY);
  expect(rows.map(({ title, detail }) => [title, detail])).toEqual([
    ['Example lunch, Wednesday', 'Keeping 200g and 2'],
    ['A meal, today', 'Keeping all of it'],
  ]);
});

test('taking it off the list says what becomes of the meals', () => {
  expect(goneText(leeks(), 'used')).toBe('Leeks used up and taken off the list.');
  expect(goneText(leeks(lunch), 'used')).toContain(
    'still counts as in the house for Example lunch',
  );
  expect(goneText(leeks(lunch, soup), 'thrown-away')).toBe(
    'Leeks thrown away and taken off the list. ' +
      'It is back on the shopping list for Example lunch and a meal.',
  );
});
