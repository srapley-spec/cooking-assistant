import { expect, test } from 'vitest';
import type { Household } from '../types.ts';
import { frozenFor } from './for-meals.ts';
import { checksFor } from './needs.ts';
import type { StoredFrozenThing } from './types.ts';

type Wanted = { who: string } & ({ avoid: string[] } | { diet: string[] });

const household = (...needs: Wanted[]): Household => ({
  v: 1,
  people: [
    { id: 'robin', name: 'Robin' },
    { id: 'ash', name: 'Ash' },
  ],
  groups: [],
  preferences: [],
  needs: needs.map((need, index) => ({ id: `need-${index}`, label: 'Invented', ...need })),
});
const noGluten = household({ who: 'robin', avoid: ['gluten'] });
const thing = (name: string, id = name): StoredFrozenThing => ({
  ...{ id, revision: 1, name, amount: null, place: 'Shelf', kind: null, unsure: false },
  ...{ frozen: null, bestBefore: null },
});
const checks = (name: string, ...meals: Parameters<typeof checksFor>[1]) =>
  checksFor(thing(name), meals);

test.each(['Sausages', 'Gluten-free sausages', 'Peas'])(
  '%s have to be checked: a name never says that food is safe',
  (name) => {
    expect(checks(name, { household: noGluten })).toEqual([
      {
        term: 'gluten',
        message: `Nobody has checked ${name} for gluten. Robin can’t have it, so check.`,
      },
    ]);
  },
);

test.each([
  ['Bread rolls', noGluten],
  ['Celery soup', household({ who: 'robin', avoid: ['celery'] })],
])('%s will not do', (name, eating) => {
  expect(checks(name, { household: eating })).toBeNull();
});

test('only the needs of whoever is eating count, and each is said once', () => {
  const eating = household(
    { who: 'robin', avoid: ['gluten'] },
    { who: 'robin', diet: ['gluten-free'] },
    { who: 'ash', diet: ['vegetarian'] },
  );
  const only = (...ids: string[]) => ({ household: eating, coming: { ids, others: 0 } });
  expect(checks('Sausages')).toEqual([]);
  expect(checks('Sausages', { household: household() })).toEqual([]);
  expect(checks('Sausages', only('ash'))).toMatchObject([{ term: 'vegetarian' }]);
  expect(checks('Sausages', only('robin'), only('robin', 'ash'))).toMatchObject([
    { term: 'gluten' },
    { term: 'vegetarian' },
  ]);
});

test('an offer says what to check, and is not made when the name says it will not do', () => {
  const offer = (item: string, name: string, meals: { household: Household }[]) =>
    frozenFor({ item }, [thing(name)], { kept: [], today: '2031-01-05', meals });
  const eating = [{ household: noGluten }];
  const plain = { thing: 'Bread rolls', text: 'Bread rolls', isMeasured: false };
  expect(offer('bread rolls', 'Bread rolls', [])).toEqual(plain);
  expect(offer('bread rolls', 'Bread rolls', eating)).toBeNull();
  expect(offer('gluten-free bread rolls', 'Gluten-free bread rolls', eating)).toMatchObject({
    checks: [{ term: 'gluten' }],
  });
});
