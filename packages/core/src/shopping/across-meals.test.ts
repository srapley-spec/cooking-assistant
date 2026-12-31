import { expect, test } from 'vitest';
import {
  buyingProgress,
  leftBy,
  leftOfSpare,
  shareSpare,
  shoppingAcross,
  type MealLine,
} from './across-meals.ts';
import { writeAmount } from './quantity.ts';

const line = (quantity: number | undefined, more: Partial<MealLine> = {}): MealLine => ({
  id: 'butter-g',
  text: writeAmount({ item: 'butter', quantity, unit: 'g' }),
  item: 'butter',
  ...(quantity === undefined ? {} : { quantity, unit: 'g' }),
  amounts: [],
  optional: false,
  recipeIds: ['cake'],
  dishIds: ['cake'],
  have: false,
  sent: null,
  held: null,
  frozen: null,
  ...more,
});
const saturday = (...lines: MealLine[]) => ({ plan: 'saturday', lines });
const sunday = (...lines: MealLine[]) => ({ plan: 'sunday', lines });
const some = (quantity: number | null) => ({ quantity });
const only = (...meals: Parameters<typeof shoppingAcross>[0]) => {
  const [first, ...rest] = shoppingAcross(meals);
  expect(rest).toEqual([]);
  if (!first) throw new Error('there is no line');
  return first;
};

test('two meals that need the same thing share a line, which says what each wants', () => {
  expect(only(saturday(line(100)), sunday(line(50)))).toMatchObject({
    text: '150 g butter',
    quantity: 150,
    state: 'to-buy',
    toSend: '150 g butter',
    meals: [
      { plan: 'saturday', text: '100 g butter', quantity: 100, state: 'to-buy', grownFrom: null },
      { plan: 'sunday', text: '50 g butter', quantity: 50, state: 'to-buy', grownFrom: null },
    ],
  });
});

test('different things and different units stay apart, in the order they are asked for', () => {
  const eggs = line(6, { id: 'eggs-count', item: 'eggs' });
  const lines = shoppingAcross([saturday(line(100)), sunday(eggs, line(50))]);
  expect(lines.map(({ id }) => id)).toEqual(['butter-g', 'eggs-count']);
});

test('what is in the house for one meal is not bought for it again', () => {
  const half = only(saturday(line(100, { have: true })), sunday(line(50)));
  expect(half).toMatchObject({ text: '50 g butter', state: 'to-buy', toSend: '50 g butter' });
  const all = only(saturday(line(100, { have: true })), sunday(line(50, { have: true })));
  expect(all).toMatchObject({ text: '150 g butter', state: 'have', toSend: null });
});

test('only what has not been sent is sent', () => {
  const sent = line(100, { sent: { quantity: 100 } });
  expect(only(saturday(sent))).toMatchObject({ state: 'sent', toSend: null });
  expect(only(saturday(sent), sunday(line(50)))).toMatchObject({
    text: '150 g butter',
    state: 'to-buy',
    toSend: '50 g butter',
  });
});

test('a meal that grows after sending needs only the difference, and says so', () => {
  const grown = only(saturday(line(160, { sent: { quantity: 100 } })));
  expect(grown).toMatchObject({ text: '160 g butter', state: 'to-buy', toSend: '60 g butter' });
  expect(grown.meals[0]?.grownFrom).toBe('100 g butter');
  const shrunk = only(saturday(line(80, { sent: { quantity: 100 } })));
  expect(shrunk).toMatchObject({ state: 'sent', toSend: null });
  expect(shrunk.meals[0]?.grownFrom).toBeNull();
});

test('something with no number is sent once for each meal', () => {
  const salt = (sent: MealLine['sent']) =>
    line(undefined, { id: 'salt-some', item: 'salt', amounts: ['to taste'], sent });
  expect(only(saturday(salt({ quantity: null })))).toMatchObject({ state: 'sent', toSend: null });
  const both = only(saturday(salt({ quantity: null })), sunday(salt(null)));
  expect(both).toMatchObject({ state: 'to-buy', toSend: 'salt, to taste' });
  expect(both).not.toHaveProperty('quantity');
  expect(both.meals[0]?.quantity).toBeNull();
});

test('it is optional only if every meal can do without it', () => {
  const optional = line(1, { optional: true });
  expect(only(saturday(optional), sunday(line(1))).optional).toBe(false);
  expect(only(saturday(optional), sunday(optional)).optional).toBe(true);
});

test('progress counts what is in the house apart from what is only on the list', () => {
  const sent = { quantity: 1 };
  const lines = [line(1), line(1, { sent }), line(1, { sent, have: true }), line(2, { sent })];
  expect(buyingProgress(lines)).toEqual({ total: 4, sent: 1, have: 1 });
  expect(buyingProgress([])).toEqual({ total: 0, sent: 0, have: 0 });
});

test('spare food a meal took is not bought, and what is sent is the rest', () => {
  const part = only(saturday(line(500, { held: some(200) })));
  expect(part).toMatchObject({ text: '300 g butter', state: 'to-buy', toSend: '300 g butter' });
  expect(part.meals[0]).toMatchObject({ quantity: 500, needed: 300, fromSpare: '200 g butter' });
  expect(only(saturday(line(500, { held: some(200), sent: some(300) }))).state).toBe('sent');
  expect(only(saturday(line(500, { held: some(500) }))).state).toBe('have');
  const grown = only(saturday(line(800, { held: some(200), sent: some(300) })));
  expect(grown).toMatchObject({ toSend: '300 g butter', meals: [{ grownFrom: '300 g butter' }] });
});

test('fractions that do not quite add up leave nothing to buy', () => {
  expect(only(saturday(line(0.3, { held: some(0.1), sent: some(0.2) }))).state).toBe('sent');
  expect(only(saturday(line(0.8, { held: some(0.7), sent: some(0.1) }))).state).toBe('sent');
});

test('spare food is offered only for the same thing, while some is still to buy', () => {
  const spare = [{ id: 'butter-g', text: '80 g butter', item: 'butter', unit: 'g', quantity: 80 }];
  const offered = (one: MealLine) => shoppingAcross([saturday(one)], { spare })[0]?.spare;
  expect(offered(line(100))).toBe('80 g butter');
  expect(offered(line(100, { id: 'butter-tbsp' }))).toBeNull();
  expect(offered(line(100, { sent: some(100) }))).toBeNull();
  expect(offered(line(100, { have: true }))).toBeNull();
});

test('spare food says what to check for whoever eats at the meals that still need it', () => {
  const people = [{ id: 'robin', name: 'Robin' }];
  const eatingWithout = (term: string) => {
    const needs = [{ id: 'need', who: 'robin', label: 'Need', avoid: [term] }];
    return { household: { v: 1 as const, people, groups: [], needs, preferences: [] } };
  };
  const spare = [{ id: 'butter-g', text: '80 g butter', item: 'butter', unit: 'g', quantity: 80 }];
  const offer = (term: string) => {
    const eating = (plans: readonly string[]) =>
      plans.includes('sunday') ? [eatingWithout(term)] : [];
    const meals = [saturday(line(2, { have: true })), sunday(line(2))];
    return shoppingAcross(meals, { spare, eating })[0];
  };
  expect(offer('gluten')).toMatchObject({
    spare: '80 g butter',
    spareChecks: [{ term: 'gluten' }],
  });
  expect(offer('butter')?.spare).toBeNull();
  const late = [saturday(line(2)), sunday(line(2, { have: true }))];
  const nobody = shoppingAcross(late, {
    spare,
    eating: (plans) => (plans.includes('sunday') ? [eatingWithout('gluten')] : []),
  });
  expect(nobody[0]).toMatchObject({ spare: '80 g butter' });
  expect(nobody[0]).not.toHaveProperty('spareChecks');
});

test('spare food goes to the first meals that still have some to buy', () => {
  const claims = [
    { plan: 'friday', line: line(100, { have: true }) },
    { plan: 'saturday', line: line(100, { sent: some(40) }) },
    { plan: 'sunday', line: line(50) },
  ];
  const shares = (quantity: number | null) => shareSpare(some(quantity), claims);
  expect(shares(80)).toEqual([
    { plan: 'saturday', quantity: 60 },
    { plan: 'sunday', quantity: 20 },
  ]);
  expect(shares(60)).toEqual([{ plan: 'saturday', quantity: 60 }]);
  expect(shares(null)).toEqual([{ plan: 'saturday', quantity: null }]);
});

test('a meal that already took some spare food takes only what it still lacks', () => {
  const claims = [
    { plan: 'saturday', line: line(100, { held: some(40) }) },
    { plan: 'sunday', line: line(50) },
  ];
  expect(shareSpare(some(80), claims)).toEqual([
    { plan: 'saturday', quantity: 60 },
    { plan: 'sunday', quantity: 20 },
  ]);
});

test('spare food that is all taken is gone, even when fractions do not add up exactly', () => {
  expect(leftOfSpare(some(80), [some(60)])).toEqual({ quantity: 20 });
  expect(leftOfSpare(some(80), [some(60), some(20)])).toBeNull();
  expect(leftOfSpare(some(0.1 + 0.2), [some(0.3)])).toBeNull();
  expect(leftOfSpare(some(null), [some(null)])).toBeNull();
});

test('a meal not cooked leaves what was in the house for it, and nothing else', () => {
  const lines = [
    line(100, { have: true }),
    line(50, { held: some(20) }),
    line(9, { sent: some(9) }),
  ];
  expect(leftBy(lines).map(({ quantity }) => quantity)).toEqual([100, 20]);
});

test('what is on the list that was sent is said, whether or not it is enough', () => {
  const sent = line(100, { sent: some(100) });
  expect(only(saturday(line(100)))).toMatchObject({ onList: null });
  expect(only(saturday(sent), sunday(line(50)))).toMatchObject({
    onList: '100 g butter',
    toSend: '50 g butter',
  });
  expect(only(saturday(line(100, { sent: some(40) })))).toMatchObject({
    onList: '40 g butter',
    toSend: '60 g butter',
  });
  // Nobody is waiting for what is already in the house.
  expect(only(saturday({ ...sent, have: true }))).toMatchObject({ onList: null, toSend: null });
});

test('what a meal keeps in the freezer is not bought, and says so', () => {
  const frozen = some(60);
  expect(only(saturday(line(100, { frozen })), sunday(line(50)))).toMatchObject({
    text: '90 g butter',
    toSend: '90 g butter',
    meals: [
      { needed: 40, fromFreezer: '60 g butter' },
      { needed: 50, fromFreezer: null },
    ],
  });
  const enough = only(saturday(line(100, { held: some(40), frozen })));
  expect(enough).toMatchObject({ text: '100 g butter', state: 'have', toSend: null });
});

test('something frozen is offered only while there is some to buy', () => {
  const offer = { thing: 'pack', text: 'Butter, 1 pack', isMeasured: false };
  const offered = (one: MealLine) =>
    shoppingAcross([saturday(one)], { frozenFor: () => offer })[0]?.frozen;
  expect(offered(line(100))).toEqual(offer);
  expect(offered(line(100, { sent: some(100) }))).toBeNull();
  expect(offered(line(100, { have: true }))).toBeNull();
});

test('whoever offers it is told which meals still have some to buy', () => {
  const asked: (readonly string[])[] = [];
  const frozenFor = (_: unknown, plans: readonly string[]) => {
    asked.push(plans);
    return null;
  };
  shoppingAcross([saturday(line(100, { have: true })), sunday(line(50))], { frozenFor });
  expect(asked).toEqual([['sunday']]);
});

test('what was kept in the freezer is never left as spare food', () => {
  const left = (one: MealLine) => leftBy([one]).map(({ quantity }) => quantity);
  expect(left(line(100, { frozen: some(100) }))).toEqual([]);
  expect(left(line(100, { frozen: some(60), have: true }))).toEqual([40]);
  expect(left(line(100, { frozen: some(100), have: true }))).toEqual([]);
  expect(left(line(100, { frozen: some(60), held: some(40) }))).toEqual([40]);
  expect(left(line(undefined, { frozen: some(null), have: true }))).toEqual([]);
});

test('the cupboard is asked only about what is still to buy and nobody has looked for', () => {
  const find = { seenOn: '2031-01-02', things: [{ text: 'Butter', isDatePast: false }] };
  const asked: (readonly string[])[] = [];
  const found = (...meals: Parameters<typeof shoppingAcross>[0]) =>
    shoppingAcross(meals, {
      inCupboard: (_, plans) => {
        asked.push(plans);
        return find;
      },
    })[0]?.cupboard;
  expect(found(saturday(line(100, { have: true })), sunday(line(50)))).toEqual(find);
  expect(asked).toEqual([['sunday']]);
  expect(found(saturday(line(100, { have: true })))).toBeUndefined();
  expect(found(saturday(line(100, { sent: { quantity: 100 } })))).toBeUndefined();
  // Some is on the list that was sent, so the rest is a top-up and not a new question.
  expect(found(saturday(line(100, { sent: { quantity: 40 } })))).toBeUndefined();
  expect(found(saturday(line(100, { notInCupboard: true })), sunday(line(50)))).toBeUndefined();
  expect(asked).toHaveLength(1);
});
