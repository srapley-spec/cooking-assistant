import { expect, test } from 'vitest';
import { formatMeal } from './meal.ts';

test('a meal is its day and its name, or whichever of them is known', () => {
  expect(formatMeal({ date: '2031-01-05', name: 'Example lunch' })).toBe(
    'Sun 5 Jan · Example lunch',
  );
  expect(formatMeal({ date: '2031-01-05', name: '' })).toBe('Sun 5 Jan');
  expect(formatMeal({ date: null, name: '' })).toBe('');
});
