import type { CupboardItem } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import {
  boughtItem,
  changedItem,
  NOTHING_TYPED,
  settledItem,
  toItem,
  withCount,
  wordsFor,
  wordsProblem,
} from './edit-item.ts';

const TODAY = '2031-01-05';
const FULL: CupboardItem = {
  ...{ name: 'Bouillon', alsoCalled: ['Stock', 'Broth'], kind: 'Tins, jars and stock' },
  ...{ brand: 'Example', pack: '500ml', count: 2, dateOnLid: '2030-11', note: 'With celery.' },
};
const typed = { ...NOTHING_TYPED, name: ' Mace ' };

test('everything known is typed back as it was, and was seen today', () => {
  expect(toItem(wordsFor(FULL), TODAY)).toEqual({ ...FULL, seenOn: TODAY });
});

test('only a name is needed, and empty boxes say nothing', () => {
  expect(wordsProblem(typed)).toBeNull();
  expect(toItem(typed, TODAY)).toEqual({ name: 'Mace', kind: 'Other', seenOn: TODAY });
  expect(toItem({ ...typed, alsoCalled: ' Blade mace,, Blade mace ,' }, TODAY).alsoCalled).toEqual([
    'Blade mace',
  ]);
});

test.each([
  [{ name: ' ' }, 'Say what it is.'],
  [{ count: '0' }, 'whole number'],
  [{ count: '1.5' }, 'whole number'],
  [{ count: 'two' }, 'whole number'],
  [{ dateOnLid: '31/02/2031' }, 'Write the date as'],
])('%o cannot be saved', (wrong, why) => {
  expect(wordsProblem({ ...typed, ...wrong })).toContain(why);
});

test.each([
  [{ name: 'Coriander seeds' }, true],
  [{ brand: 'Other' }, true],
  [{ count: '3' }, false],
  [{ note: 'Nearly empty.' }, false],
])('changing %o settles what it is: %s', (change, isSettled) => {
  const unsure = { ...FULL, unconfirmed: 'Seeds or ground.' };
  const now = changedItem(unsure, { ...wordsFor(unsure), ...change }, TODAY);
  expect(now.unconfirmed === undefined).toBe(isSettled);
  expect(settledItem(unsure, TODAY)).toEqual({ ...FULL, seenOn: TODAY });
});

test('a new one has no date yet, and keeps what was noted about what is in it', () => {
  expect(boughtItem(FULL, TODAY)).toEqual({
    ...{ name: 'Bouillon', alsoCalled: ['Stock', 'Broth'], kind: 'Tins, jars and stock' },
    ...{ brand: 'Example', pack: '500ml', count: 1, note: 'With celery.', seenOn: TODAY },
  });
  const honey = { name: 'Honey', kind: 'Other' };
  expect(boughtItem(honey, TODAY)).toEqual({ ...honey, seenOn: TODAY });
  expect(withCount(FULL, 1, TODAY)).toEqual({ ...FULL, count: 1, seenOn: TODAY });
});

test('other names nobody touched stay as they were, even with a comma in one', () => {
  const was = { ...FULL, alsoCalled: ['Tomatoes, chopped'] };
  const noted = { ...wordsFor(was), note: 'Nearly empty.' };
  expect(changedItem(was, noted, TODAY)).toMatchObject({
    ...{ alsoCalled: ['Tomatoes, chopped'], note: 'Nearly empty.' },
  });
  expect(changedItem(was, { ...noted, alsoCalled: 'Passata' }, TODAY).alsoCalled).toEqual([
    'Passata',
  ]);
  expect(changedItem(was, { ...noted, alsoCalled: '' }, TODAY)).not.toHaveProperty('alsoCalled');
});
