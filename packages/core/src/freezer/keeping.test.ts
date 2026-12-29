import { expect, test } from 'vitest';
import { addMonths } from './days.ts';
import { FREEZER_KINDS, keepingOf, roughlyFrozen, useFirst } from './keeping.ts';
import type { FrozenThing } from './types.ts';

const TODAY = '2031-06-15';
const thing = (change: Partial<FrozenThing> = {}): FrozenThing => ({
  name: 'Example mince',
  amount: null,
  place: 'Top drawer',
  kind: 'meat',
  frozen: { from: TODAY, to: TODAY },
  bestBefore: null,
  unsure: false,
  ...change,
});
const frozenOn = (day: string) => thing({ frozen: { from: day, to: day } });

test('a month later is the same day, or the last one of a shorter month', () => {
  expect(addMonths('2031-01-31', 1)).toBe('2031-02-28');
  expect(addMonths('2031-11-30', 3)).toBe('2032-02-29');
  expect(addMonths('2031-01-15', -1)).toBe('2030-12-15');
});

test.each([
  ['2031-06-01', 'later', '2031-09-01'],
  ['2031-04-17', 'later', '2031-07-17'],
  ['2031-04-16', 'soon', '2031-07-16'],
  ['2031-03-15', 'soon', '2031-06-15'],
  ['2031-03-14', 'past-best', '2031-06-14'],
])('meat frozen on %s is %s, best by %s', (day, state, bestBy) => {
  expect(keepingOf(frozenOn(day), TODAY)).toEqual({ state, bestBy });
});

test('each kind keeps for its own time, and says where that is from', () => {
  for (const [kind, { months, source }] of Object.entries(FREEZER_KINDS)) {
    const { bestBy } = keepingOf(thing({ kind }), TODAY);
    expect(bestBy).toBe(addMonths(TODAY, months));
    expect(source).toMatch(/Food Standards Agency|safefood/);
  }
});

test.each([
  ['no date', { frozen: null }],
  ['no kind', { kind: null }],
  ['a kind there is no guidance for', { kind: 'toString' }],
])('with %s nothing is guessed', (_, change) => {
  expect(keepingOf(thing(change), TODAY)).toEqual({ state: 'not-known', bestBy: null });
});

test('a date on the packet is used instead, even when nothing else is known', () => {
  const packet = { bestBefore: '2032-01-01', kind: null, frozen: null };
  expect(keepingOf(thing(packet), TODAY)).toEqual({ state: 'later', bestBy: '2032-01-01' });
  const old = thing({ bestBefore: '2031-06-14' });
  expect(keepingOf(old, TODAY).state).toBe('past-best');
});

test('a rough answer says past its best only when that is certain', () => {
  const state = (answer: 'this-month' | 'few-months' | 'over-six-months') =>
    keepingOf(thing({ frozen: roughlyFrozen(answer, TODAY) }), TODAY).state;
  expect(state('this-month')).toBe('later');
  expect(state('few-months')).toBe('soon');
  expect(state('over-six-months')).toBe('past-best');
});

test('a rough answer goes on ageing', () => {
  const guessed = thing({ frozen: roughlyFrozen('this-month', TODAY) });
  expect(keepingOf(guessed, '2031-08-20').state).toBe('soon');
  expect(keepingOf(guessed, '2031-09-16').state).toBe('past-best');
});

test('what to use first comes first, and what cannot be judged comes last', () => {
  const named = (name: string, change: Partial<FrozenThing>) => thing({ name, ...change });
  const on = (day: string) => ({ frozen: { from: day, to: day } });
  const things = [
    named('Unknown', { frozen: null }),
    named('New', on(TODAY)),
    named('Older', on('2031-02-01')),
    named('Soon b', on('2031-04-01')),
    named('Oldest', { frozen: roughlyFrozen('over-six-months', TODAY) }),
    named('Soon a', on('2031-04-01')),
  ];
  const order = useFirst(things, TODAY).map(({ thing: { name } }) => name);
  expect(order).toEqual(['Oldest', 'Older', 'Soon a', 'Soon b', 'New', 'Unknown']);
  expect(things[0]?.name).toBe('Unknown');
});
