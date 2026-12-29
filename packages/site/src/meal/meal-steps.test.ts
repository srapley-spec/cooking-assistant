import { expect, test } from 'vitest';
import { mealSteps, type MealSoFar } from './meal-steps.ts';

const meal: MealSoFar = {
  current: 'plan',
  menu: 'example-lunch',
  plan: 'example-1',
  cook: null,
};
const hrefs = (change: Partial<MealSoFar>) =>
  Object.fromEntries(mealSteps({ ...meal, ...change }).map(({ name, href }) => [name, href]));
const progress = (change: Partial<MealSoFar>) =>
  mealSteps({ ...meal, ...change }).map((step) => step.progress);

test('every stage of a planned meal opens from every other', () => {
  expect(hrefs({ cook: { id: 'c1', state: 'cooking' } })).toEqual({
    Choose: '/menu/?id=example-lunch&plan=example-1',
    Adjust: '/adjust/?plan=example-1',
    Plan: '/plan/?id=example-1',
    Shop: '/shop/?id=example-1',
    Cook: '/cook/?id=example-1',
    After: '/debrief/?id=c1',
  });
});

test('stages the meal has not reached still open', () => {
  expect(hrefs({})['After']).toBe('/debrief/?plan=example-1&menu=example-lunch');
  expect(hrefs({ plan: undefined })).toMatchObject({
    Choose: '/menu/?id=example-lunch',
    Plan: '/plan/?menu=example-lunch',
    Cook: '/cook/?menu=example-lunch',
  });
  expect(hrefs({ plan: undefined, menu: undefined })['Choose']).toBe('/recipes/');
});

test('prep on its own has nothing to talk over yet', () => {
  expect(hrefs({ cook: { id: 'c1', state: 'prep' } })['After']).toContain('plan=example-1');
});

test('how far the meal has got does not depend on which stage is being looked at', () => {
  const cooking = { id: 'c1', state: 'cooking' } as const;
  const far = ['done', null, 'done', null, 'under-way', null];
  expect(progress({ cook: cooking })).toEqual(far);
  expect(progress({ cook: cooking, current: 'choose' })).toEqual(far);
  expect(progress({ cook: { id: 'c1', state: 'finished' } })[4]).toBe('done');
});

test('looking ahead never makes a stage look finished', () => {
  expect(progress({ current: 'after' })).toEqual(['done', null, null, null, null, null]);
  expect(progress({ plan: undefined, current: 'after' })).toEqual(Array(6).fill(null));
});

test('a dish on no menu is chosen again from its plan', () => {
  expect(hrefs({ menu: undefined })['Choose']).toBe('/menu/?plan=example-1');
});

test('shopping is done only once everything is in the house', () => {
  const shop = (sent: number, have: number) => progress({ shopping: { total: 3, sent, have } })[3];
  expect([shop(0, 0), shop(1, 0), shop(1, 2), shop(0, 3)]).toEqual([
    null,
    'under-way',
    'under-way',
    'done',
  ]);
  expect(progress({ shopping: { total: 0, sent: 0, have: 0 } })[3]).toBeNull();
});

test('a plan that no longer works needs a look, wherever the meal is listed', () => {
  const steps = mealSteps({ ...meal, current: null, isBroken: true });
  expect(steps[2]?.progress).toBe('needs-a-look');
  expect(steps.some(({ current }) => current)).toBe(false);
});
