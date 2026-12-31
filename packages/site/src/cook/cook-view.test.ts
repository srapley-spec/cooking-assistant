import type { CookState, CookStep } from '@cooking-assistant/core';
import { describe, expect, test } from 'vitest';
import away from '../../../../tests/contracts/i2/states/away.json' with { type: 'json' };
import degraded from '../../../../tests/contracts/i2/states/degraded.json' with { type: 'json' };
import held from '../../../../tests/contracts/i2/states/food-cooling.json' with { type: 'json' };
import running from '../../../../tests/contracts/i2/states/running.json' with { type: 'json' };
import { asOfNow } from './as-of-now.ts';
import { toCookView } from './cook-view.ts';
import type { MealWishes } from './meal-view.ts';
import { toOvenLine } from './oven-view.ts';
import { toProbeTile } from './probe-view.ts';

const MINUTE = 60_000;
const NONE: MealWishes = { selected: null, showEarlier: false, finishedInPlace: false };

function look(state: object, { minutes = 0, wishes = NONE } = {}) {
  const heard = { link: 'live', heardAt: 0, cook: state as CookState } as const;
  const live = asOfNow(heard, minutes * MINUTE, []);
  if (!live.cook) throw new Error('no cook');
  return toCookView(live, { cook: live.cook, waiting: 0, curves: [], wishes });
}
const row = (view: ReturnType<typeof look>, id: string) =>
  view.timers.find((timer) => timer.row.id === id);

describe('timers', () => {
  test('everything unfinished is there once, soonest first, and one is next', () => {
    const { timers } = look(running);
    const ids = running.steps.filter(({ status }) => status !== 'done').map(({ id }) => id);
    expect(timers.map(({ row: { id } }) => id).sort()).toEqual(ids.sort());
    expect(timers.map(({ row: { next } }) => next)).toEqual(timers.map((_, index) => index === 0));
    expect(timers[0]?.row.text).toBe('Chop the example vegetables');
  });

  test('a probe’s time is a forecast, says so, and says what the probe reads', () => {
    const roast = row(look(running), 'example-roast/roast')?.row;
    expect(roast?.clock).toMatch(/^~\d\d:19$/);
    expect(roast?.text).toBe('Take the example roast out of the main oven');
    expect(roast?.detail).toBe('Probe 1 is 42.1°C, rising 1.4°C a minute. Target 60°C.');
    expect(roast?.tags).toContain('Probe 1');
  });

  test('an old reading is never given as what the probe reads now', () => {
    const probes = (running as CookState).probes.map((probe) => ({ ...probe, stale: true }));
    const roast = row(look({ ...running, probes }), 'example-roast/roast')?.row;
    expect(roast?.detail).toBe(
      'Target 60°C. Check by hand. Type in what you read, under Temperatures.',
    );
  });

  test('a probe’s target says how long the food then has to stay hot', () => {
    const hold = { minimum: 58, minutes: 2 };
    const steps = (running as CookState).steps.map((step) => ({
      ...step,
      ...(step.probes && { probes: step.probes.map((probe) => ({ ...probe, hold })) }),
    }));
    const roast = row(look({ ...running, steps }), 'example-roast/roast')?.row;
    expect(roast?.detail).toContain('Then keep it at 58°C or above for 2 minutes.');
  });

  test('a timer says when to start it, then what to do when it ends', () => {
    const steam = 'example-vegetables/steam';
    expect(row(look(running), steam)?.row.text).toBe('Steam the example vegetables');
    const started = row(look(running, { minutes: 12 }), steam);
    expect(started?.row.text).toBe('Take the example vegetables off the heat');
    expect(started?.row.away).toBe('In 8 minutes');
  });

  test('a running timer can be given more time; an action or a probe cannot', () => {
    const view = look(running);
    expect(row(view, 'timer-1')?.choices.moreTime).toBe(15);
    expect(row(view, 'example-vegetables/chop')?.choices.moreTime).toBeNull();
    expect(row(view, 'example-roast/roast')?.choices.moreTime).toBeNull();
    expect(row(view, 'example-vegetables/steam')?.choices.moreTime).toBeNull();
  });

  test('what was changed is marked, and by whom', () => {
    const flags = (id: string) => row(look(running), id)?.row.flags.map(({ text }) => text);
    expect(flags('timer-1')).toEqual(['Changed by the assistant']);
    expect(flags('example-vegetables/chop')).toEqual(['Due now', 'Changed for this meal']);
  });

  test('the next one can be said aloud', () => {
    expect(look(running).nextAloud).toMatch(/: Chop the example vegetables\.$/);
  });
});

describe('the whole meal', () => {
  test('a job is listed to its end, under its dish, on both lists', () => {
    const { timers, meal } = look(running);
    const rows = [
      ['example-vegetables/chop', 'Example vegetables'],
      ['example-vegetables/put-on', undefined],
      ['example-vegetables/steam', undefined],
      ['timer-1', 'Added during the cook'],
      ['example-roast/roast', 'Example roast'],
      ['example-roast/rest', undefined],
      ['example-roast/serve', undefined],
    ];
    expect(timers.map(({ row: { id, heading } }) => [id, heading])).toEqual(rows);
    expect(meal.rows.slice(1).map(({ id, heading }) => [id, heading])).toEqual(rows);
  });

  test('the current step is open until another is picked', () => {
    expect(look(running).meal.selected?.step.id).toBe('example-vegetables/chop');
    const wishes = { ...NONE, selected: 'example-roast/serve' };
    expect(look(running, { wishes }).meal.selected?.step.id).toBe('example-roast/serve');
  });

  test('a long run of finished steps is folded away and can be shown', () => {
    const steps = running.steps.map((step, index) =>
      index < 5 ? { ...step, marked: { mark: 'done', at: running.now, by: 'shared' } } : step,
    );
    const folded = look({ ...running, steps }).meal;
    expect(folded).toMatchObject({ earlier: 3, progress: '5 of 8 done' });
    expect(folded.rows).toHaveLength(5);
    const wishes = { ...NONE, showEarlier: true };
    expect(look({ ...running, steps }, { wishes }).meal.rows).toHaveLength(8);
  });
});

const IN_PLACE: MealWishes = { ...NONE, finishedInPlace: true };
const START = Date.parse(running.now);
const at = (minute: number) => new Date(START + minute * MINUTE).toISOString();
const step = (id: string, over: Partial<CookStep>): CookStep => ({
  ...{ id, text: id, recipeId: null, kind: 'action', estimated: false, changed: false },
  ...{ start: at(-60), end: at(-55), status: 'done' },
  ...over,
});
const mark = (minute: number, as: 'done' | 'skipped' = 'done') => ({
  status: as,
  marked: { mark: as, at: at(minute), by: 'shared' },
});
const cookWith = (...steps: CookStep[]) => ({ ...running, steps });

describe('finished steps kept in the list', () => {
  const roast = { start: at(-50), end: at(10), kind: 'fixed', endText: 'take it out' } as const;
  const chop = step('chop', { start: at(-5), end: at(0), status: 'due' });
  const serve = step('serve', { start: at(30), end: at(35), status: 'not-started' });

  const listed = (steps: CookStep[]) =>
    look(cookWith(...steps), { wishes: IN_PLACE }).listed.map((one) =>
      'finishedRow' in one ? `${one.finishedRow.text} ✓` : one.row.text,
    );
  const rows = (steps: CookStep[]) =>
    look(cookWith(...steps), { wishes: IN_PLACE }).meal.rows.map(({ id }) => id);

  test.each([
    ['under way', { status: 'under-way' }, { ...mark(10), end: at(10) }],
    ['not begun', { ...{ start: at(15), end: at(60) }, status: 'not-started' }, mark(0, 'skipped')],
  ] as const)('a timer that is %s keeps its place and its words once marked', (_name, was, is) => {
    const before = [chop, step('roast', { ...roast, ...was }), serve];
    const after = [chop, step('roast', { ...roast, ...was, ...is }), serve];
    expect(rows(after)).toEqual(['chop', 'roast', 'serve']);
    expect(rows(after)).toEqual(rows(before));
    expect(listed(after).map((text) => text.replace(' ✓', ''))).toEqual(listed(before));
    expect(listed(after)[1]).toContain('✓');
  });

  test('a finished step is small and marked done, and nothing is folded away', () => {
    const steps = running.steps.map((one, index) =>
      index < 5 ? { ...one, marked: { mark: 'done', at: running.now, by: 'shared' } } : one,
    );
    const { meal, finished } = look({ ...running, steps }, { wishes: IN_PLACE });
    expect(meal).toMatchObject({ earlier: 0, finished: 5 });
    expect(meal.rows).toHaveLength(8);
    expect(meal.rows.filter(({ small }) => small).map(({ flag }) => flag.text)).toEqual(
      Array.from({ length: 5 }, () => 'Done'),
    );
    expect(finished).toEqual([]);
  });

  test('a finished step keeps its job together, and its heading', () => {
    const rice = { recipeId: 'a', topic: 'Rice' };
    const rinse = step('rinse', { ...rice, start: at(-5), end: at(0) });
    const cover = step('cover', {
      ...{ ...rice, kind: 'fixed', status: 'not-started', after: ['rinse'] },
      ...{ start: at(0), end: at(10) },
    });
    const fry = step('fry', { ...{ recipeId: 'a', topic: 'Curry' }, start: at(0), end: at(2) });
    const steps = [{ ...fry, status: 'due' as const }, cover, { ...rinse, ...mark(0) }];
    const view = look(cookWith(...steps), { wishes: IN_PLACE });
    const headed = [
      ['rinse', 'Rice'],
      ['cover', undefined],
      ['fry', 'Curry'],
    ];
    expect(view.meal.rows.map(({ id, heading }) => [id, heading])).toEqual(headed);
    const both = view.listed.map((one) => ('row' in one ? one.row : one.finishedRow));
    expect(both.map(({ id, heading }) => [id, heading])).toEqual(headed);
  });

  test('what is next is never a finished step', () => {
    const view = look(cookWith(step('peel', mark(-55)), chop, serve), { wishes: IN_PLACE });
    expect(view.nextAloud).toMatch(/: chop\.$/);
    expect(view.listed.filter((one) => 'row' in one && one.row.next)).toHaveLength(1);
  });
});

test('the last job left still has its heading once the others are finished', () => {
  const rice = step('rice', { topic: 'Rice', start: at(0), end: at(10), status: 'due' });
  const { timers } = look(cookWith(step('fry', { topic: 'Curry', ...mark(-5) }), rice));
  expect(timers.map(({ row: { id, heading } }) => [id, heading])).toEqual([['rice', 'Rice']]);
});

describe('away from home, or with no readings from it', () => {
  test.each([
    ['away', away],
    ['degraded', degraded],
  ])('%s: temperatures are typed in and ovens are not checked', (_name, state) => {
    const view = look(state);
    expect(view.byHand).toEqual([{ number: 1, label: 'Example roast, centre' }]);
    expect(view.ovens).toEqual([]);
    expect(row(view, 'example-roast/roast')?.row.detail).toContain('Type in what you read');
  });

  test.each([
    ['has sent nothing', { value: null, at: null }],
    ['has gone quiet', { stale: true }],
    ['was last typed in', { typed: true }],
  ])('a probe that %s is typed in, though the house still reports', (_name, over) => {
    const probes = running.probes.map((probe) => ({ ...probe, ...over })) as CookState['probes'];
    const view = look({ ...running, probes });
    expect(view.byHand).toEqual([{ number: 1, label: 'Example roast, centre' }]);
    expect(view.ovens).toHaveLength(running.ovens.length);
    expect(row(view, 'example-roast/roast')?.row.detail).toContain('Type in what you read');
    const marked = { mark: 'done', at: running.now, by: 'shared' };
    const steps = running.steps.map((step) => ({ ...step, status: 'done', marked }));
    expect(look({ ...running, probes, steps }).byHand).toEqual([]);
  });

  test('a probe that goes quiet while its food is kept hot is typed in until the hold is over', () => {
    const cook = held as unknown as CookState;
    const probes = cook.probes.map((probe) => ({ ...probe, stale: true }));
    expect(look(cook).byHand).toEqual([]);
    expect(look({ ...cook, probes }).byHand).toHaveLength(1);
    const marked = { mark: 'done', at: cook.now, by: 'shared' } as const;
    const steps = cook.steps.map((step) => (step.kind === 'hold' ? { ...step, marked } : step));
    expect(look({ ...cook, probes, steps }).byHand).toEqual([]);
  });

  test('only a cook at home has a kitchen speaker to switch', () => {
    expect(look(away).speakerOn).toBeNull();
    expect(look(running).speakerOn).toBe(true);
    expect(look(running).byHand).toEqual([]);
  });
});

test('a joint that is out says when, and how far it has risen since', () => {
  const out = new Date(Date.parse(running.now) - 5 * MINUTE).toISOString();
  const steps = running.steps.map((step) =>
    step.kind === 'probe'
      ? { ...step, status: 'done', marked: { mark: 'done', at: out, by: 'shared' } }
      : step,
  );
  const cook = { ...running, steps } as CookState;
  const [state] = cook.probes;
  if (!state) throw new Error('no probe');
  const curves = [{ ...state, readings: [{ at: out, value: 40 }] }];
  expect(toProbeTile(state, { steps: cook.steps, curves }).meaning).toMatch(
    /^Out at \d\d:01\. Up 2\.1°C since\.$/,
  );
  expect(toProbeTile(state, cook).meaning).toMatch(/^Out at \d\d:01\.$/);
});

describe('ovens', () => {
  const setting = { mode: 'fan', temperature: 160 };
  const reported = { ...setting, on: true, at: running.now };
  test.each([
    ['matches', { reported, expected: setting, matches: true }, '160°C fan', null, 'done'],
    [
      'differs',
      { reported: { ...reported, temperature: 200 }, expected: setting, matches: false },
      '200°C fan',
      'The step needs 160°C fan',
      'unconfirmed',
    ],
    [
      'is off',
      { reported: { ...reported, on: false }, expected: setting, matches: false },
      'Off',
      'The step needs 160°C fan',
      'unconfirmed',
    ],
    [
      'says only how hot it is inside',
      {
        reported: { mode: 'fan', on: true, measured: 186, at: running.now },
        expected: setting,
        matches: null,
      },
      'Fan, 186°C inside now',
      'The step needs 160°C fan',
      null,
    ],
    ['is silent', { reported: null, expected: null, matches: null }, 'Not reporting', null, null],
  ])('an oven that %s', (_name, state, said, wanted, tone) => {
    const line = toOvenLine({ id: 'main-oven', ...state });
    expect(line).toMatchObject({ name: 'Main oven', reported: said, wanted });
    expect(line.flag?.tone ?? null).toBe(tone);
  });
});

test('a timer says how much goes in, and once it has begun that it began with that', () => {
  const steam = 'example-vegetables/steam';
  const carrots = { id: 'carrots', item: 'carrots', quantity: 300, unit: 'g' };
  const salt = { id: 'salt', item: 'salt', amount: 'to taste', again: true as const };
  const steps = (running as CookState).steps.map((step) =>
    step.id === steam ? { ...step, ingredients: [carrots, salt] } : step,
  );
  const ahead = row(look({ ...running, steps }), steam);
  expect(ahead?.row.needs).toEqual(['300g carrots']);
  expect(ahead?.details.needs).toEqual(['300g carrots', 'salt, to taste']);
  const started = row(look({ ...running, steps }, { minutes: 12 }), steam);
  expect(started?.row.needs).toEqual(['Started with 300g carrots']);
  expect(started?.details.needs).toHaveLength(2);
});

test('the whole meal says how hot the oven is, and the open step says the rest', () => {
  const setting = { mode: 'fan', temperature: 200, note: 'Unless the packet says otherwise.' };
  const id = 'example-roast/roast';
  const steps = (running as CookState).steps.map((step) =>
    step.id === id ? { ...step, setting } : step,
  );
  const { meal } = look({ ...running, steps }, { wishes: { ...NONE, selected: id } });
  expect(meal.rows.find((one) => one.id === id)?.tags).toContain('200°C fan');
  expect(meal.selected?.step.tags).toContain('200°C fan Unless the packet says otherwise.');
});
