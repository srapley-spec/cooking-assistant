import { expect, test } from 'vitest';
import { freeFor, frozenFor, keptFor, type KeptFrozen } from './for-meals.ts';
import type { FrozenAmount, StoredFrozenThing } from './types.ts';

const thing = (id: string, over: Partial<StoredFrozenThing> = {}): StoredFrozenThing => ({
  ...{ id, revision: 1, name: id, amount: null, place: 'Shelf', kind: null, unsure: false },
  ...{ frozen: null, bestBefore: null },
  ...over,
});
const amount = (quantity: number, unit?: string): FrozenAmount => ({ quantity, unit });
const kept = (quantity: number | null, unit: string | null, about = 'mince'): KeptFrozen => ({
  ...{ plan: 'saturday', line: 'any', thing: about },
  ...{ quantity, unit },
});
const grams = { item: 'beef mince', unit: 'g', quantity: 400 };
const thighs = { item: 'chicken thighs', quantity: 6 };

test.each([
  ['the same unit', grams, amount(500, 'g'), 500],
  ['kilos against grams', grams, amount(1.5, 'kg'), 1500],
  ['millilitres against litres', { ...grams, unit: 'l' }, amount(500, 'ml'), 0.5],
  ['a count', thighs, amount(8), 8],
  ['a count that names what is counted', thighs, amount(8, 'thighs'), 8],
  ['a bag against grams', grams, amount(1, 'big bag'), 'all'],
  ['a weight against a volume', { ...grams, unit: 'ml' }, amount(500, 'g'), 'all'],
  ['packs against a count', thighs, amount(2, 'packs'), 'all'],
  ['no amount given', grams, null, 'all'],
  ['a line with no amount', { item: 'mince' }, amount(500, 'g'), 'all'],
])('%s', (_, line, there, free) => {
  expect(freeFor(line, { id: 'mince', amount: there }, [])).toBe(free);
});

test('what meals keep is not offered to another', () => {
  const free = (there: FrozenAmount | null, ...all: KeptFrozen[]) =>
    freeFor(grams, { id: 'mince', amount: there }, all);
  expect(free(amount(1, 'kg'), kept(300, 'g'), kept(0.2, 'kg'))).toBe(500);
  expect(free(amount(500, 'g'), kept(300, 'g', 'peas'))).toBe(500);
  expect(free(amount(500, 'g'), kept(600, 'g'))).toBe(0);
  expect(free(amount(500, 'g'), kept(null, 'g'))).toBe(0);
  expect(free(amount(500, 'g'), kept(2, null))).toBe(0);
  expect(free(amount(1, 'big bag'), kept(null, 'g'))).toBe(0);
});

const offer = (things: StoredFrozenThing[], all: KeptFrozen[] = [], line: object = grams) =>
  frozenFor({ ...grams, ...line }, things, { kept: all, today: '2031-01-05' });

test('the one to use first is offered, and the next once a meal keeps all of it', () => {
  const day = (on: string) => ({ kind: 'meat', frozen: { from: on, to: on } });
  const fresh = thing('fresh', {
    name: 'Beef mince',
    amount: amount(500, 'g'),
    ...day('2030-12-20'),
  });
  const old = thing('old', { name: 'Beef mince', amount: amount(1, 'pack'), ...day('2030-08-02') });
  expect(offer([fresh, old])).toEqual({
    thing: 'old',
    text: 'Beef mince, 1 pack',
    isMeasured: false,
  });
  expect(offer([fresh, old], [kept(null, 'g', 'old')])).toEqual({
    ...{ thing: 'fresh', text: 'Beef mince, 500 g', isMeasured: true },
  });
  expect(offer([fresh, old], [kept(null, 'g', 'old'), kept(500, 'g', 'fresh')])).toBeNull();
});

test('only something to cook with, named by the line, is offered', () => {
  expect(offer([thing('Beef mince')])).toMatchObject({ text: 'Beef mince' });
  expect(offer([thing('Lamb mince')])).toBeNull();
  expect(offer([thing('Beef mince', { unsure: true })])).toBeNull();
  expect(offer([thing('Beef mince', { kind: 'cooked-meal' })])).toBeNull();
});

test.each([
  ['gluten-free bread', 'Bread'],
  ['bread (gluten-free)', 'Bread'],
  ['bread, free from gluten', 'Bread'],
  ['GF bread', 'Bread'],
  ['gluten-free puff pastry', 'Puff pastry'],
  ['gluten free sausages', 'Sausages'],
  ['vegetarian sausages', 'Sausages'],
  ['dairy-free butter', 'Butter'],
  ['nut-free pesto', 'Pesto'],
  ['oat milk', 'Milk'],
  ['rice noodles', 'Noodles'],
  ['chicken stock', 'Chicken'],
  ['lemon juice', 'Lemon'],
  ['bread', 'Gluten-free bread'],
])('%s is not offered %s', (item, name) => {
  expect(offer([thing(name, { amount: amount(500, 'g') })], [], { item })).toBeNull();
});

test.each([
  ['gluten-free bread', 'Gluten-free bread'],
  ['bread, sliced', 'Bread'],
  ['frozen peas', 'Peas'],
  ['boneless, skinless chicken thighs', 'Chicken thighs'],
  ['leeks, trimmed and finely sliced', 'Leek'],
])('%s is offered %s', (item, name) => {
  expect(offer([thing(name)], [], { item })).toMatchObject({ thing: name });
});

test('a line keeps the sum of what it takes, and all of something is always enough', () => {
  expect(keptFor(grams, [])).toBeNull();
  expect(keptFor(grams, [kept(100, 'g'), kept(150, 'g')])).toEqual({ quantity: 250 });
  expect(keptFor(grams, [kept(100, 'g'), kept(null, 'g')])).toEqual({ quantity: 400 });
  expect(keptFor({ item: 'salt' }, [kept(null, null)])).toEqual({ quantity: null });
});
