import { expect, test } from 'vitest';
import type { Cupboard, CupboardItem } from '../types.ts';
import { validateCupboard } from '../validate/documents.ts';
import { cupboardFor } from './cupboard.ts';
import { cupboardNow, keptCupboard, listedAs, type CupboardChange } from './kept.ts';

const thing = (name: string, more: Partial<CupboardItem> = {}): CupboardItem => ({
  ...{ name, kind: 'Invented' },
  ...more,
});
const LIST: Cupboard = {
  ...{ v: 1, checkedOn: '2031-01-02' },
  items: [thing('Mace'), thing('Beans', { brand: 'Example', pack: '400g' }), thing('Beans')],
  gaps: ['A jar with no label.'],
};
const change = (id: string, more: Partial<CupboardChange> = {}): CupboardChange => ({
  ...{ id, revision: 1, item: null, gone: null },
  ...more,
});
function cupboardWith(changes: CupboardChange[]): Cupboard {
  const now = cupboardNow(LIST, changes);
  if (!now) throw new Error('There is a list, so there is a cupboard');
  return now;
}
const MACE = 'listed-mace';

test('with nothing changed it is the list, and every thing in it has an id of its own', () => {
  const kept = keptCupboard(LIST, []);
  expect(kept.things.map(({ id, revision }) => [id, revision])).toEqual([
    [MACE, 0],
    ['listed-beans_example_400g', 0],
    ['listed-beans', 0],
  ]);
  expect(kept.gaps).toEqual([{ id: 'gap-a-jar-with-no-label', text: 'A jar with no label.' }]);
  expect(kept.ranOut).toEqual([]);
  expect(cupboardNow(LIST, [])).toEqual(LIST);
});

test('two that are just alike are told apart', () => {
  const twice = { ...LIST, items: [thing('Mace'), thing('Mace'), thing('Mace')] };
  const ids = keptCupboard(twice, []).things.map(({ id }) => id);
  expect(ids).toEqual([MACE, `${MACE}_2`, `${MACE}_3`]);
});

test('what was changed is in its place, and what was added is after the rest', () => {
  const changes = [
    change(MACE, { revision: 3, item: thing('Mace', { count: 2, seenOn: '2031-01-04' }) }),
    change('new', { item: thing('Honey') }),
  ];
  const { things } = keptCupboard(LIST, changes);
  expect(things.map(({ name }) => name)).toEqual(['Mace', 'Beans', 'Beans', 'Honey']);
  expect(things[0]).toMatchObject({ revision: 3, count: 2, seenOn: '2031-01-04' });
  const now = cupboardNow(LIST, changes);
  expect(validateCupboard(now).errors).toEqual([]);
  expect(JSON.stringify(now)).not.toContain('revision');
});

test('what ran out is kept apart, and what was a mistake is nowhere', () => {
  const changes = [
    change(MACE, { gone: 'used-up' }),
    change('listed-beans', { gone: 'removed' }),
    change('gap-a-jar-with-no-label', { gone: 'removed' }),
  ];
  const kept = keptCupboard(LIST, changes);
  expect(kept.things.map(({ id }) => id)).toEqual(['listed-beans_example_400g']);
  expect(kept.ranOut.map(({ id }) => id)).toEqual([MACE]);
  expect(kept.gaps).toEqual([]);
  expect(cupboardNow(LIST, changes)).toMatchObject({ items: [{ brand: 'Example' }], gaps: [] });
});

test('when the list loses a thing, only what somebody changed about it stays', () => {
  const shorter = { ...LIST, items: [] };
  const left = [change(MACE), change('listed-beans', { item: thing('Beans', { count: 4 }) })];
  expect(keptCupboard(shorter, left).things).toMatchObject([{ name: 'Beans', count: 4 }]);
});

test('with no list there is only what was added, and nothing at all is not an empty cupboard', () => {
  expect(cupboardNow(null, [])).toBeNull();
  const added = [
    change('a', { item: thing('Mace', { seenOn: '2031-01-06' }) }),
    change('b', { item: thing('Honey', { seenOn: '2031-01-04' }) }),
  ];
  expect(cupboardNow(null, added)).toMatchObject({ checkedOn: '2031-01-04', items: [{}, {}] });
  expect(cupboardNow({ ...LIST, items: [], gaps: [] }, [])).toMatchObject({ items: [] });
});

test('what an id is of', () => {
  expect(listedAs(LIST, MACE)).toBe('item');
  expect(listedAs(LIST, 'gap-a-jar-with-no-label')).toBe('gap');
  expect(listedAs(LIST, 'mace')).toBeNull();
  expect(listedAs(null, MACE)).toBeNull();
});

test('something seen on a later day than the rest says so', () => {
  const beans = { item: 'beans', amounts: [] };
  const today = '2031-01-10';
  const changes = [change('listed-beans', { item: thing('Beans', { seenOn: '2031-01-09' }) })];
  const both = cupboardFor(beans, cupboardWith(changes), { today });
  expect(both).toEqual({
    seenOn: '2031-01-02',
    things: [
      { text: 'Beans, Example, 400g', isDatePast: false },
      { text: 'Beans', isDatePast: false, seenOn: '2031-01-09' },
    ],
  });
  const one = [...changes, change('listed-beans_example_400g', { gone: 'used-up' })];
  expect(cupboardFor(beans, cupboardWith(one), { today })).toEqual({
    seenOn: '2031-01-09',
    things: [{ text: 'Beans', isDatePast: false }],
  });
});
