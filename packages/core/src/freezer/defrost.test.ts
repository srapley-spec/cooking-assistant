import { expect, test } from 'vitest';
import { defrostRows } from './defrost.ts';
import type { FrozenAmount, StoredFrozenThing } from './types.ts';

const thing = (kind: string | null, amount: FrozenAmount | null = null): StoredFrozenThing => ({
  ...{ id: 'one', revision: 1, name: 'Example joint', place: 'Shelf', kind, amount },
  ...{ frozen: null, bestBefore: null, unsure: false },
});
const rowFor = (one: StoredFrozenThing) => defrostRows([{ thing: 'one' }, { thing: 'one' }], [one]);

test('what a meal keeps is moved to the fridge the day before, once', () => {
  expect(rowFor(thing('meat'))).toEqual([
    {
      id: 'defrost-one',
      text: 'Move this from the freezer to the fridge to defrost: Example joint',
      minutes: 2,
      anchor: { to: 'day-before' },
    },
  ]);
  expect(defrostRows([{ thing: 'other' }], [thing('meat')])).toEqual([]);
});

test('vegetables and bread stay frozen, and what nobody named the kind of does not', () => {
  expect(rowFor(thing('fruit-and-vegetables'))).toEqual([]);
  expect(rowFor(thing('bread-and-baking'))).toEqual([]);
  expect(rowFor(thing(null))).toHaveLength(1);
});

test.each([
  [{ quantity: 2, unit: 'kg' }, null],
  [{ quantity: 5000, unit: 'g' }, '3 days before'],
  [{ quantity: 2.5, unit: 'kg' }, '2 days before'],
  [{ quantity: 5000, unit: 'ml' }, null],
  [{ quantity: 8 }, null],
])('%j needs %s', (amount, says) => {
  const [row] = rowFor(thing('meat', amount));
  if (says) expect(row?.text).toContain(says);
  else expect(row?.text).not.toContain('days before');
});
