import { expect, test } from 'vitest';
import { needsAmong, newNeeds, stepNeeds } from './step-needs.ts';

const leaves = { id: 'leaves', item: 'dried leaves', quantity: 2 };
const water = {
  id: 'water',
  item: 'boiling water',
  quantity: 60,
  unit: 'ml',
  again: true as const,
};
const salt = { id: 'salt', item: 'salt', amount: 'to taste', batches: 3 };

test('everything a step uses is said with how much', () => {
  expect(stepNeeds({ ingredients: [leaves, water, salt] })).toEqual([
    '2 dried leaves',
    '60ml boiling water',
    'salt, to taste, for all 3 batches',
  ]);
});

test('what several steps use is said as their total, and never as one step’s amount', () => {
  const butter = { id: 'butter', item: 'butter', quantity: 50, unit: 'g', shared: true as const };
  const pepper = { id: 'pepper', item: 'pepper', amount: 'to taste', shared: true as const };
  expect(stepNeeds({ ingredients: [butter, { ...butter, batches: 4 }, pepper] })).toEqual([
    '50g butter, in all',
    '50g butter, for all 4 batches',
    'pepper, to taste',
  ]);
});

test('a list leaves out what an earlier step had out already', () => {
  expect(newNeeds({ ingredients: [leaves, water] })).toEqual(['2 dried leaves']);
});

test('a cook that began before steps carried amounts says none', () => {
  expect(stepNeeds({})).toEqual([]);
  expect(newNeeds({})).toEqual([]);
});

const chocolate = { id: 'chocolate', item: 'chocolate', unit: 'g' };
const share = (quantity: number) => ({ ...chocolate, quantity, part: true as const });

test("a step's own share reads as a share", () => {
  expect(newNeeds({ ingredients: [share(100)] })).toEqual(['100g of the chocolate']);
});

test('what only shares are taken of is still got out, once and whole', () => {
  const steps = [
    { ingredients: [leaves] },
    { ingredients: [share(100)] },
    { ingredients: [share(50)] },
  ];
  expect(needsAmong(steps)).toEqual(['2 dried leaves', '150g chocolate']);
});

test('where a step has the whole of it out, its shares are nothing more to get out', () => {
  const whole = { ...chocolate, quantity: 150, shared: true as const };
  const steps = [
    { ingredients: [whole] },
    { ingredients: [share(100)] },
    { ingredients: [share(50)] },
  ];
  expect(needsAmong(steps)).toEqual(['150g chocolate, in all']);
});
