import type { StoredFrozenThing } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { applyWords, wordsFor, wordsProblem } from './edit-thing.ts';
import { toFreezerView, type Looking } from './freezer-view.ts';
import { toSave, type CheckLine } from './inventory.ts';

const today = '2031-01-05';
const thing = (id: string, over: Partial<StoredFrozenThing> = {}): StoredFrozenThing => ({
  ...{ id, revision: 1, name: id, amount: null, place: 'Shelf', kind: 'meat', unsure: false },
  ...{ frozen: { from: '2030-12-20', to: '2030-12-20' }, bestBefore: null },
  ...over,
});
const catalogue = { recipes: {}, menus: {}, cooks: [] } as unknown as Catalogue;
const looking: Looking = {
  ...{ today, order: 'use-first', text: '', openId: undefined, alwaysOpen: false },
};
const view = (things: StoredFrozenThing[], over: Partial<Looking> = {}) =>
  toFreezerView(things, catalogue, { ...looking, ...over });

const old = thing('old', { frozen: { from: '2030-08-02', to: '2030-08-02' } });
const rough = thing('rough', { frozen: { from: '2030-07-05', to: '2030-12-05' } });
const undated = thing('undated', { frozen: null, place: 'Door' });

test('what is past its best is first, still called safe, and what is not known is last', () => {
  const { groups, counts } = view([undated, thing('new'), rough, old]);
  expect(groups.map(({ title, rows }) => [title, rows[0]?.flags[0]?.text])).toEqual([
    ['Past its best, still safe · 1', 'Past its best, still safe'],
    ['Best in the next month · 1', 'May be past its best, still safe'],
    ['Best later · 1', 'Best by 20 March'],
    ['Date or kind not known · 1', undefined],
  ]);
  expect(counts).toBe('4 things · 2 places');
});

test('age is never said to make food unsafe', () => {
  for (const one of [old, rough, undated, thing('odd', { kind: null })]) {
    const why = view([one], { openId: one.id }).open?.why ?? '';
    expect(why).not.toMatch(/unsafe|expired|throw/i);
  }
  expect(view([old], { openId: 'old' }).open?.why).toContain('Frozen 2 August 2030. Meat');
});

test('something nobody can name is not called safe', () => {
  for (const over of [{ frozen: null }, { frozen: old.frozen }]) {
    const { open } = view([thing('tub', { ...over, unsure: true })], { openId: 'tub' });
    expect(open?.why).not.toContain('safe');
    expect(open?.flags.map(({ text }) => text).join()).not.toContain('safe');
  }
});

test('it can be listed by place, and searched by name or place', () => {
  expect(view([old, undated], { order: 'by-place' }).groups.map(({ title }) => title)).toEqual([
    'Door · 1',
    'Shelf · 1',
  ]);
  expect(view([old, undated], { text: 'door' }).groups).toHaveLength(1);
  expect(view([old], { text: 'zzz' }).noMatch).toContain('zzz');
});

test('beside the list something is open; on its own nothing is until it is tapped', () => {
  expect(view([undated, old]).open).toBeNull();
  expect(view([undated, old], { alwaysOpen: true }).open?.id).toBe('old');
});

test('a correction changes only what was typed over', () => {
  const words = wordsFor(rough);
  expect(applyWords(rough, { ...words, name: 'Mince' })).toEqual({ ...rough, name: 'Mince' });
  expect(applyWords(rough, { ...words, frozen: '2030-11-01' }).frozen).toEqual({
    from: '2030-11-01',
    to: '2030-11-01',
  });
  const unsure = thing('red', { unsure: true });
  expect(applyWords(unsure, { ...wordsFor(unsure), amount: '1 tub' }).unsure).toBe(true);
  expect(applyWords(unsure, { ...wordsFor(unsure), name: 'Sauce' }).unsure).toBe(false);
  expect(wordsProblem({ ...words, frozen: '2031-01-06' }, today)).toContain('still to come');
});

test('one answer dates everything in the drawer that has no date of its own', () => {
  const line = (id: string, over = {}): CheckLine => ({
    id,
    read: {
      ...{ name: id, amount: null, kind: null, frozen: null },
      ...{ bestBefore: null, unsure: false, check: null },
      ...over,
    },
  });
  const lines = [
    line('peas'),
    line('mince', { frozen: { from: '2030-10-01', to: '2030-10-31' } }),
    line('fish', { bestBefore: '2031-09-01', check: 'Hard to read' }),
  ];
  const saved = toSave(lines, { place: 'Shelf', when: 'this-month', today });
  expect(saved.map(({ frozen, unsure }) => [frozen?.from, unsure])).toEqual([
    ['2031-01-01', false],
    ['2030-10-01', false],
    [undefined, true],
  ]);
  expect(saved[0]).not.toHaveProperty('check');
  expect(toSave(lines, { place: 'Shelf', when: 'not-known', today })[0]?.frozen).toBeNull();
});
