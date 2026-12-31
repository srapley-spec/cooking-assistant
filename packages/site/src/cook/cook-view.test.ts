import type { CookState, LocalMark, Mark } from '@cooking-assistant/core';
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

function look(state: object, { minutes = 0, wishes = NONE, marks = [] as LocalMark[] } = {}) {
  const heard = { link: 'live', heardAt: 0, cook: state as CookState } as const;
  const live = asOfNow(heard, minutes * MINUTE, marks);
  if (!live.cook) throw new Error('no cook');
  return toCookView(live, { cook: live.cook, waiting: 0, curves: [], wishes });
}
const row = (view: ReturnType<typeof look>, id: string) =>
  view.timers.find((timer) => timer.row.id === id);

test('with several probes in one thing, it says which part each is in', () => {
  const steps = (running as CookState).steps.map((step) => ({
    ...step,
    ...(step.probes && {
      probes: [...step.probes, { number: 2, label: 'Example thigh', target: 65 }],
    }),
  }));
  const roast = row(look({ ...running, steps }), 'example-roast/roast')?.row;
  expect(roast?.detail).toContain('Example roast, centre: Probe 1 is 42.1°C');
  expect(roast?.detail).toContain('Example thigh: Target 65°C. Check by hand.');
});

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

describe('finished steps kept in the list', () => {
  const IN_PLACE: MealWishes = { ...NONE, finishedInPlace: true };
  const unfinished = (running as CookState).steps
    .filter(({ marked }) => !marked)
    .map(({ id }) => id);

  /** What both lists say of one step: its time, without the mark of a guess, and its words. */
  function said(minutes: number, id: string, marks: LocalMark[] = []) {
    const view = look(running, { minutes, wishes: IN_PLACE, marks });
    const inMeal = view.meal.rows.find((one) => one.id === id);
    const listed = view.listed.find(({ choices }) => choices.id === id);
    const inList = listed && ('row' in listed ? listed.row : listed.finishedRow);
    return [inMeal, inList].map((one) => `${one?.clock.replace('~', '')} ${one?.text}`);
  }
  const markAt = (minutes: number, stepId: string, mark: Mark): LocalMark => ({
    stepId,
    mark: { mark, at: new Date(Date.parse(running.now) + minutes * MINUTE).toISOString(), by: 'x' },
  });

  test.each([0, 5, 11, 16, 25])(
    'marked %d minutes on, early or late, each step keeps its time and its words',
    (minutes) => {
      for (const id of unfinished) {
        for (const mark of ['done', 'skipped'] as const) {
          const marks = [markAt(minutes, id, mark)];
          expect(said(minutes, id, marks), `${id} ${mark}`).toEqual(said(minutes, id));
          expect(said(minutes + 20, id, marks), `${id} ${mark} later`).toEqual(said(minutes, id));
        }
      }
    },
  );

  test('a second mark without signal keeps the place the step had after the first', () => {
    const roast = markAt(16, 'example-roast/roast', 'done');
    const rest = markAt(18, 'example-roast/rest', 'done');
    expect(said(18, 'example-roast/rest', [roast, rest])).toEqual(
      said(18, 'example-roast/rest', [roast]),
    );
  });

  test.each([0, 5, 11, 16, 25])('marking a step %d minutes on moves nothing', (minutes) => {
    const order = (marks: LocalMark[]) => {
      const { meal, listed } = look(running, { minutes, wishes: IN_PLACE, marks });
      expect(listed.map(({ choices }) => choices.id)).toEqual(meal.rows.map(({ id }) => id));
      return meal.rows.map(({ id }) => id);
    };
    for (const id of unfinished) expect(order([markAt(minutes, id, 'done')])).toEqual(order([]));
  });

  test('a finished step is small and marked done, and nothing is folded away', () => {
    const steps = running.steps.map((one, index) =>
      index < 5 ? { ...one, marked: { mark: 'done', at: running.now, by: 'shared' } } : one,
    );
    const { meal, finished } = look({ ...running, steps }, { wishes: IN_PLACE });
    expect(meal).toMatchObject({ earlier: 0, finished: 5 });
    expect(meal.rows).toHaveLength(8);
    const flags = meal.rows.filter(({ small }) => small).map(({ flag }) => flag.text);
    expect(flags).toEqual(Array.from({ length: 5 }, () => 'Done'));
    expect(finished).toEqual([]);
  });

  test('what is next is never a finished step', () => {
    const view = look(running, { wishes: IN_PLACE });
    expect(view.nextAloud).toMatch(/: Chop the example vegetables\.$/);
    expect(view.listed.filter((one) => 'row' in one && one.row.next)).toHaveLength(1);
  });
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
