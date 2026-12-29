import { expect, test } from 'vitest';
import { whereabouts, type MealInView } from './whereabouts.ts';

const meal: MealInView = {
  current: 'plan',
  menu: 'example-lunch',
  plan: 'example-1',
  cook: null,
};

test('says which stage this is, and separately how far the meal has got', () => {
  const where = (change: Partial<MealInView>, isKnown = true) =>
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
  const bought = { total: 3, sent: 0, have: 1 };
  expect(where({ shopping: bought })).toContain('has got as far as Shop.');
  expect(where({ shopping: { ...bought, have: 0 } })).toContain('You are on Plan, which is');
  // With no answer from the Worker, nothing is claimed.
  expect(where({}, false)).toBe('You are on Plan.');
});
