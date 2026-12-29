import { expect, test } from 'vitest';
import { parseNumber } from './parse.ts';
import { formatMinutes, formatSetting } from './measures.ts';
import { formatIngredient, formatQuantity } from './quantity.ts';
import { formatAway } from './time.ts';
import { count, inWords, readable } from './words.ts';

test.each([
  [{ quantity: 175, unit: 'g' }, '175g'],
  [{ quantity: 2.5, unit: 'kg' }, '2.5kg'],
  [{ quantity: 1.5, unit: 'tsp' }, '1½ tsp'],
  [{ quantity: 0.5 }, '½'],
  [{ quantity: 1 / 3, unit: 'tbsp' }, '⅓ tbsp'],
  [{ quantity: 8 }, '8'],
  [{ quantity: 1.1 }, '1.1'],
  [{ quantity: 0, unit: 'g' }, '0g'],
  [{ amount: 'to taste' }, 'to taste'],
  [{}, ''],
])('%j reads as "%s"', (amount, text) => {
  expect(formatQuantity(amount)).toBe(text);
});

test('an amount in words follows the ingredient; a number comes before it', () => {
  expect(formatIngredient({ item: 'salt', amount: 'to taste' })).toBe('salt, to taste');
  expect(formatIngredient({ item: 'eggs', quantity: 3 })).toBe('3 eggs');
  expect(formatIngredient({ item: 'water' })).toBe('water');
});

test.each([
  [10, '10 min'],
  [0, '0 min'],
  [60, '1 hr'],
  [118, '1 hr 58 min'],
  [119.7, '2 hr'],
  [{ min: 15, max: 20 }, '15 min to 20 min'],
])('%j minutes reads as "%s"', (minutes, text) => {
  expect(formatMinutes(minutes)).toBe(text);
});

test.each([
  [0, 'Now'],
  [1, 'In 1 minute'],
  [-3, '3 minutes ago'],
  [90, 'In 90 minutes'],
  [125, 'In 2 hr 5 min'],
])('%i minutes away reads as "%s"', (minutes, text) => {
  const now = Date.parse('2031-01-05T12:00:00Z');
  expect(formatAway(new Date(now + minutes * 60_000).toISOString(), now)).toBe(text);
});

test('a setting names only what the recipe states', () => {
  expect(formatSetting({ mode: 'fan', temperature: 160 })).toBe('160°C fan');
  expect(formatSetting({ note: 'medium heat' })).toBe('medium heat');
});

test('words', () => {
  expect(readable('main-oven')).toBe('Main oven');
  expect([inWords([]), inWords(['a']), inWords(['a', 'b', 'c'])]).toEqual(['', 'a', 'a, b and c']);
  expect([count(1, 'dish', 'dishes'), count(2, 'dish', 'dishes')]).toEqual(['1 dish', '2 dishes']);
});

test('a number may use either decimal mark, and one that could be read two ways is refused', () => {
  expect(['1.5', ' 1,5 ', '-2', '1500', '1.125'].map(parseNumber)).toEqual([
    1.5, 1.5, -2, 1500, 1.125,
  ]);
  for (const typed of ['1,500', '1,500.5', 'lots', '', 'Infinity', '0x10', '1e3', '1.']) {
    expect(parseNumber(typed), typed).toBeNull();
  }
});
