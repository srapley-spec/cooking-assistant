import type { StoredFrozenThing } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { freezerLink } from './freezer-link.ts';

const thing = (day: string, over: Partial<StoredFrozenThing> = {}): StoredFrozenThing => ({
  ...{ id: day, revision: 1, name: 'Example mince', amount: null, place: 'Shelf', kind: 'meat' },
  ...{ frozen: { from: day, to: day }, bestBefore: null, unsure: false },
  ...over,
});
const old = thing('2030-08-02');
const older = thing('2030-07-02');
const fresh = thing('2030-12-20');
const unknown = thing('2030-06-02', { unsure: true });

test.each([
  ['nothing at all', [], 'List what is in it, a drawer at a time'],
  ['nothing old', [fresh], 'What is there, and what to use first'],
  ['one old thing', [fresh, old], '1 thing past its best, still safe'],
  ['two old things', [old, older], '2 things past their best, still safe'],
  ['something nobody can name', [old, unknown], '2 things past their best'],
])('with %s in it', (_, things, detail) => {
  const link = freezerLink(things, '2031-01-05');
  expect(link).toMatchObject({ href: '/freezer/', title: 'In the freezer' });
  expect(link.detail).toBe(detail);
});
