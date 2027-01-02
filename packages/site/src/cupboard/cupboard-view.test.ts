import type { KeptCupboard, StoredCupboardItem } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { toCupboardView, type Looking } from './cupboard-view.ts';

const thing = (name: string, more: Partial<StoredCupboardItem> = {}): StoredCupboardItem => ({
  ...{ id: name, revision: 0, name, kind: 'Spices' },
  ...more,
});
const KEPT: KeptCupboard = {
  checkedOn: '2031-01-02',
  things: [
    thing('Salt', { unconfirmed: 'What it is.' }),
    thing('Mace', { dateOnLid: '2030-11', count: 2 }),
    thing('Bouillon', { kind: 'Jars', alsoCalled: ['Stock'], brand: 'Example', pack: '500ml' }),
    thing('Honey', { kind: 'Jars', dateOnLid: '2032', count: 1 }),
  ],
  ranOut: [thing('Thyme', { brand: 'Example', dateOnLid: '2030', note: 'Old.' })],
  gaps: [{ id: 'gap', text: 'A jar.' }],
};
const view = (looking: Partial<Looking> = {}, kept: Partial<KeptCupboard> = {}) =>
  toCupboardView({ ...KEPT, ...kept }, { today: '2031-01-05', text: '', show: 'all', ...looking });
const shown = (looking: Partial<Looking>) =>
  view(looking).groups.flatMap(({ rows }) => rows.map(({ thing: { name } }) => name));

test('things are in their groups, in order of name', () => {
  const { groups, counts, isFolded, isEmpty } = view();
  expect(groups.map(({ title }) => title)).toEqual(['Jars', 'Spices']);
  expect(shown({})).toEqual(['Bouillon', 'Honey', 'Mace', 'Salt']);
  expect(counts).toBe('4 things · all of it looked through on 2 Jan');
  expect([isFolded, isEmpty]).toEqual([false, false]);
});

test('a row says what is known, and what wants looking at', () => {
  const [jars, spices] = view().groups;
  expect(jars?.rows).toMatchObject([
    { detail: 'Example · 500ml', end: '', flags: [], oneFewer: null, oneMore: null },
    { detail: 'Date on the lid: 2032', end: '× 1', oneFewer: null, oneMore: 2 },
  ]);
  expect(spices?.rows).toMatchObject([
    { detail: '', flags: [{ text: 'Date on the lid: Nov 2030, now past' }], oneFewer: 1 },
    { flags: [{ tone: 'unconfirmed', text: 'Not sure. What it is.' }] },
  ]);
});

test('it is searched by any of its names and by its make, and narrowed to what to sort out', () => {
  expect(shown({ text: 'stock' })).toEqual(['Bouillon']);
  expect(shown({ text: 'example' })).toEqual(['Bouillon']);
  expect(view({ text: 'example' }).ranOut).toHaveLength(1);
  expect(view({ text: 'zzz' }).noMatch).toBe('Nothing here matches “zzz”.');
  expect(view({ text: 'thyme' })).toMatchObject({ noMatch: null, groups: [], ranOut: [{}] });
  expect(view({ text: 'zzz' }, { things: [] }).noMatch).not.toBeNull();
  expect(shown({ show: 'unsure' })).toEqual(['Salt']);
  expect(shown({ show: 'past' })).toEqual(['Mace']);
  expect(view().shows.map(({ label }) => label)).toEqual([
    'Everything',
    'Not sure · 1',
    'Date now past · 1',
  ]);
});

test('once the last thing is sorted out, everything is shown again', () => {
  const things = [thing('Salt')];
  const after = view({ show: 'unsure' }, { things });
  expect(after).toMatchObject({ shows: [], show: 'all', groups: [{ rows: [{}] }] });
});

test('a long list begins folded, until somebody looks for something', () => {
  const things = Array.from({ length: 21 }, (_, n) => thing(`Example ${n}`, { count: 1 }));
  expect(view({}, { things }).isFolded).toBe(true);
  expect(view({ text: 'example' }, { things }).isFolded).toBe(false);
  expect(view({}, { things: things.slice(1) }).isFolded).toBe(false);
});

test('what ran out says what to buy, and not how old the last one was', () => {
  expect(view().ranOut).toMatchObject([{ detail: 'Example', end: '', flags: [] }]);
});

test('with nothing ever listed it says so, and new things still have somewhere to go', () => {
  const nothing = { checkedOn: null, things: [], ranOut: [], gaps: [] };
  expect(view({}, nothing)).toMatchObject({ isEmpty: true, noMatch: null, counts: '0 things' });
  expect(view({}, nothing).kinds.at(-1)).toEqual({ id: 'Other', label: 'Other' });
  expect(view().kinds.map(({ id }) => id)).toContain('Jars');
});
