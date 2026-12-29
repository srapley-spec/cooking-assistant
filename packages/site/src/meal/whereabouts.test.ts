import { expect, test } from 'vitest';
import type { MealSoFar } from './meal-steps.ts';
import { whereabouts } from './whereabouts.ts';

const meal: MealSoFar = {
  current: 'plan',
  menu: 'example-lunch',
  plan: 'example-1',
  cook: null,
};

test('says which stage this is, and separately how far the meal has got', () => {
  const where = (change: Partial<MealSoFar>, isKnown = true) =>
    whereabouts({ ...meal, ...change }, isKnown).replace(' Tap any stage, in any order.', '');
  expect(where({})).toBe('You are on Plan, which is as far as this meal has got.');
  expect(where({ plan: undefined, current: 'choose' })).toContain('as far as this meal has got');
  expect(where({ current: 'after' })).toBe(
    'You are looking at After. This meal has got as far as Plan.',
  );
  expect(where({ cook: { id: 'c1', state: 'cooking' } })).toBe(
    'You are looking at Plan. This meal has got as far as Cook.',
  );
  expect(where({ cook: { id: 'c1', state: 'finished' } })).toBe(
    'You are looking at Plan. This meal has been cooked.',
  );
  // Prep, which can be the day before, is not the meal being cooked.
  expect(where({ cook: { id: 'c1', state: 'prep' }, current: 'cook' })).toBe(
    'You are on Cook. Some of this meal’s prep has been started.',
  );
  // With no answer from the Worker, nothing is claimed.
  expect(where({}, false)).toBe('You are on Plan.');
});
