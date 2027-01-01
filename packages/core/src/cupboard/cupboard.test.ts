import { expect, test } from 'vitest';
import type { CupboardItem, Household } from '../types.ts';
import { cupboardFor, cupboardList } from './cupboard.ts';

const TODAY = '2031-01-04';
const thing = (name: string, more: Partial<CupboardItem> = {}): CupboardItem => ({
  ...{ name, kind: 'Invented' },
  ...more,
});
const find = (
  item: string,
  things: CupboardItem[],
  more: { unit?: string; amounts?: string[] } = {},
) =>
  cupboardFor(
    { item, amounts: [], ...more },
    { v: 1, checkedOn: '2031-01-02', items: things },
    { today: TODAY },
  );

test.each([
  ['ground cumin', 'Ground cumin'],
  ['Dried lime leaves', 'Lime leaves'],
  ['chickpeas, drained and rinsed', 'Chickpeas'],
  ['fennel seeds, crushed', 'Fennel seeds'],
  ['chopped tomatoes', 'Chopped tomatoes'],
])('%s may be the %s in the cupboard', (item, name) => {
  expect(find(item, [thing(name)])?.things).toMatchObject([{ text: name }]);
});

test.each([
  ['smoked paprika', 'Paprika'],
  ['paprika', 'Smoked paprika'],
  ['gluten-free stock', 'Stock'],
  ['fresh thyme', 'Thyme'],
  ['frozen thyme', 'Thyme'],
  ['thyme, chopped', 'Thyme'],
  ['curry', 'Curry paste'],
])('%s is not the %s in the cupboard', (item, name) => {
  expect(find(item, [thing(name)])).toBeNull();
});

test('a bunch or a handful of a herb is a fresh one', () => {
  expect(find('thyme', [thing('Thyme')], { unit: 'bunch' })).toBeNull();
  expect(find('thyme', [thing('Thyme')], { amounts: ['a small handful'] })).toBeNull();
  expect(find('thyme', [thing('Thyme')], { unit: 'tsp', amounts: ['to taste'] })).not.toBeNull();
});

test('what recipes call the same thing finds it, under its own name', () => {
  const paste = thing('Example paste', { alsoCalled: ['Example curry paste'] });
  expect(find('example curry paste', [paste])?.things).toMatchObject([{ text: 'Example paste' }]);
});

test('something nobody is sure of is never found', () => {
  expect(find('salt', [thing('Salt', { unconfirmed: 'What it is.' })])).toBeNull();
});

test('everything that may do is listed, with its label and the day it was seen', () => {
  const things = [
    thing('Beans', { brand: 'Example', pack: '400g', count: 3, note: 'In water.' }),
    thing('Beans', { brand: 'Other', count: 1 }),
  ];
  expect(find('beans', things)).toEqual({
    seenOn: '2031-01-02',
    things: [
      { text: 'Beans, Example, 400g, 3 of them', isDatePast: false, note: 'In water.' },
      { text: 'Beans, Other', isDatePast: false },
    ],
  });
});

test.each([
  ['2030', true],
  ['2031', false],
  ['2030-12', true],
  ['2031-01', false],
  ['2031-01-03', true],
  ['2031-01-04', false],
])('a lid that says %s: is its date over? %s', (dateOnLid, isDatePast) => {
  expect(find('mace', [thing('Mace', { dateOnLid })])?.things).toEqual([
    { text: 'Mace', dateOnLid, isDatePast },
  ]);
});

test('it is held to what whoever is eating cannot have', () => {
  const household: Household = {
    ...{ v: 1, people: [{ id: 'robin', name: 'Robin' }], groups: [], preferences: [] },
    needs: [{ id: 'need', who: 'robin', label: 'Invented', avoid: ['gluten'] }],
  };
  const known = { today: TODAY, meals: [{ household }] };
  const inHouse = (...items: CupboardItem[]) => ({ v: 1 as const, checkedOn: TODAY, items });
  const twoStocks = inHouse(thing('Stock'), thing('Stock', { brand: 'Other' }));
  const found = cupboardFor({ item: 'stock', amounts: [] }, twoStocks, known);
  expect(found?.things).toHaveLength(2);
  expect(found?.checks).toEqual([
    {
      term: 'gluten',
      message: 'Nobody has checked Stock for gluten. Robin can’t have it, so check.',
    },
  ]);
  const pasta = inHouse(thing('Barley'));
  expect(cupboardFor({ item: 'barley', amounts: [] }, pasta, known)).toBeNull();
});

test.each([{ alsoCalled: ['Barley stock'] }, { note: 'Contains wheat.' }])(
  'its other names and its note rule it out too: %o',
  (more) => {
    const household: Household = {
      ...{ v: 1, people: [{ id: 'robin', name: 'Robin' }], groups: [], preferences: [] },
      needs: [{ id: 'need', who: 'robin', label: 'Invented', avoid: ['gluten'] }],
    };
    const items = [thing('Stock', more)];
    const stock = (...meals: { household: Household }[]) =>
      cupboardFor(
        { item: 'stock', amounts: [] },
        { v: 1, checkedOn: TODAY, items },
        { today: TODAY, meals },
      );
    expect(stock({ household })).toBeNull();
    expect(stock()?.things).toHaveLength(1);
  },
);

test('the whole list leaves out what nobody is sure of, and how it is grouped', () => {
  const things = [
    thing('Mace', { alsoCalled: ['Blade mace'], count: 2, dateOnLid: '2030', note: 'Whole.' }),
    thing('Salt', { unconfirmed: 'What it is.' }),
  ];
  const cupboard = { v: 1 as const, checkedOn: '2031-01-02', items: things };
  expect(cupboardList(cupboard, { today: TODAY })).toEqual({
    seenOn: '2031-01-02',
    things: [
      {
        ...{ name: 'Mace', alsoCalled: ['Blade mace'], count: 2 },
        ...{ dateOnLid: '2030', note: 'Whole.', isDatePast: true },
      },
    ],
  });
});

test('the whole list leaves out what is known to break a need of somebody eating', () => {
  const household: Household = {
    ...{ v: 1, people: [{ id: 'robin', name: 'Robin' }], groups: [], preferences: [] },
    needs: [{ id: 'need', who: 'robin', label: 'Invented', avoid: ['gluten'] }],
  };
  const items = [thing('Barley'), thing('Stock', { note: 'Contains wheat.' }), thing('Honey')];
  const names = (...meals: { household: Household }[]) =>
    cupboardList({ v: 1, checkedOn: TODAY, items }, { today: TODAY, meals }).things.map(
      ({ name }) => name,
    );
  expect(names({ household })).toEqual(['Honey']);
  expect(names()).toEqual(['Barley', 'Stock', 'Honey']);
});
