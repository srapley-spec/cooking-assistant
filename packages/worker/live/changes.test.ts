import { genericKitchen, type LiveStep } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import limits from '../config/limits.json';
import { addTimer, changeTimer, markStep, settleChange, shiftCook, stepsMoved } from './changes.ts';
import { newRecord, type CookSeed, type LiveRecord } from './record.ts';
import { running } from './running.ts';
import { later, MINUTE } from './time.ts';

const NOW = '2027-01-03T12:00:00.000Z';
const at = (minutes: number) => later(NOW, minutes * MINUTE);
const steam: LiveStep = {
  ...{ id: 'steam', recipeId: 'example', text: 'Steam', start: at(-5), end: at(5) },
  ...{ kind: 'fixed', changed: false },
};
const boil = { ...steam, id: 'boil', start: at(5), end: at(10) };
const seed: CookSeed = {
  ...{ id: 'cook', plan: null, pins: {}, mode: 'away', courses: [], steps: [steam, boil] },
  ...{ prep: [], prepOnly: false, kitchen: genericKitchen, hotHolding: null },
};
const record = newRecord(seed, at(-5));
const noReadings = { thinned: () => [] };
const change = (from: LiveRecord, timerId: string, minutes: number) =>
  changeTimer(running(from, noReadings, NOW), { timerId, minutes, actor: 'assistant' }, NOW);

test('undoing the assistant’s second change goes back to before its first', () => {
  const twice = change(change(record, 'steam', 20), 'steam', 30);
  expect(twice.changes).toHaveLength(1);
  const undone = undo(twice);
  expect(undone.steps.find(({ id }) => id === 'steam')).toEqual(steam);
  expect(undone.changes).toEqual([]);
});

test('a timer that has not started cannot be given a new time', () => {
  expect(() => change(record, 'boil', 20)).toThrow('has not started');
});

test('there is a limit to the timers one cook can be given', () => {
  const timer = { text: 'Stir', minutes: 5, actor: 'assistant' } as const;
  let full = record;
  for (let n = 0; n < limits.maxAddedTimers; n += 1) full = addTimer(full, timer, NOW).record;
  expect(() => addTimer(full, timer, NOW)).toThrow('too many timers');
});

const roast: LiveStep = {
  ...{ id: 'roast', recipeId: 'example', text: 'Roast', start: at(-60), end: at(-10) },
  ...{ kind: 'probe', changed: false, probes: [{ number: 1, label: 'Roast', target: 60 }] },
};
const rest = { ...steam, id: 'rest', start: at(-10), end: at(10), after: ['roast'] };
const carve = { ...steam, id: 'carve', start: at(10), end: at(15), after: ['rest'] };
const waiting = { ...record, startedAt: at(-60), steps: [roast, rest, carve] };
const mark = (
  from: LiveRecord,
  request: { stepId?: string; mark: 'done' | 'skipped' | 'undo'; actor?: 'person' },
  now = NOW,
) =>
  markStep(
    from,
    { stepId: 'roast', by: 'sam', actor: 'assistant', ...request },
    { now, readings: noReadings },
  );
/** A mark keeps the time its row showed then, which undoing something else does not rewrite. */
const apartFromPlaces = (from: LiveRecord) => ({
  ...from,
  marks: Object.fromEntries(
    Object.entries(from.marks).map(([id, { mark, at, by }]) => [id, { mark, at, by }]),
  ),
});
const live = (from: LiveRecord, now = NOW) => running(from, noReadings, now);
const undo = (from: LiveRecord, now = NOW, index = 0) =>
  settleChange(live(from, now), from.changes[index]?.id ?? '', 'undo', now);
const starts = ({ steps }: Pick<LiveRecord, 'steps'>) => steps.map(({ start }) => start);

test('undoing a mark on a probe step puts back the times of what waited for it', () => {
  const marked = mark(waiting, { mark: 'done' });
  expect(starts(live(marked, at(5)))).toEqual([at(-60), NOW, at(20)]);
  const again = mark(marked, { mark: 'skipped' }, at(5));
  expect(undo(marked)).toEqual(waiting);
  expect(undo(again, at(5))).toEqual(waiting);
});

test('undoing a mark keeps what a person has done since', () => {
  const marked = mark(waiting, { mark: 'done' });
  const moved = shiftCook(live(marked), { minutes: 10, actor: 'person' }, NOW);
  expect(undo(moved)).toEqual(shiftCook(live(waiting), { minutes: 10, actor: 'person' }, NOW));
  const rested = mark(marked, { stepId: 'rest', mark: 'done', actor: 'person' });
  expect(Object.keys(undo(rested).marks)).toEqual(['rest']);
});

const courses = [{ name: 'Main', serveAt: at(40) }];
const soon = { ...steam, id: 'soon', start: at(4), end: at(9), dueBy: at(9) };
const meal = { ...record, courses, steps: [steam, soon, { ...carve, after: ['soon'] }] };
const move = (from: LiveRecord, minutes: number) =>
  shiftCook(live(from), { minutes, actor: 'assistant' }, NOW);

test.each([-45, -10, -3, 10])('undoing a move of %i minutes puts everything back', (minutes) => {
  const moved = move(meal, minutes);
  expect(starts(moved)).not.toEqual(starts(meal));
  expect(undo(moved)).toEqual(meal);
  expect(undo(moved, at(1))).toEqual(meal);
});

test('undoing a move leaves a step that has begun since at the time it began', () => {
  const undone = undo(move(meal, 10), at(15));
  expect(starts(undone)).toEqual([at(-5), at(14), at(10)]);
  expect(undone).toMatchObject({ courses, shiftMinutes: 0 });
});

test('a step still waiting for a probe goes back, though its moved time has come', () => {
  const late = { ...rest, start: at(5), end: at(25) };
  const roasting = { ...roast, end: at(5) };
  const moved = move({ ...waiting, steps: [roasting, late] }, 10);
  expect(starts(moved)).toEqual([at(-60), at(15)]);
  expect(starts(undo(moved, at(16)))).toEqual([at(-60), at(5)]);
});

const keep: LiveStep = { ...steam, id: 'keep', kind: 'hold', end: at(4) };
const held = { ...meal, steps: [keep, { ...soon, after: ['keep'] }] };
const ends = ({ steps }: LiveRecord) => steps.map(({ end }) => end);

test('a hold under way lasts longer after a move, and as long as before once undone', () => {
  const moved = move(held, 10);
  expect(moved.steps).toMatchObject([{ start: at(-5), end: at(14) }, { dueBy: at(19) }]);
  expect(undo(moved)).toEqual(held);
});

test('a time someone set stands, whether the move came before it or after', () => {
  const set = (from: LiveRecord) =>
    changeTimer(live(from), { timerId: 'keep', minutes: 7, actor: 'person' }, NOW);
  expect(ends(move(set(held), 10))).toEqual([at(7), at(19)]);
  expect(ends(undo(move(set(held), 10)))).toEqual([at(7), at(9)]);
  expect(ends(undo(set(move(held, 10))))).toEqual([at(7), at(9)]);
});

const early = later(NOW, 1);
const does = {
  'gives a timer a new time': (from) => change(from, 'keep', 7),
  'marks what is under way': (from) => mark(from, { stepId: 'keep', mark: 'done' }),
  'marks what is still to come': (from) => mark(from, { stepId: 'soon', mark: 'skipped' }),
  'gives a new time, then marks it': (from) =>
    mark(change(from, 'keep', 7), { stepId: 'keep', mark: 'done' }),
  'moves the schedule': (from) => move(from, 10),
} satisfies Record<string, (from: LiveRecord) => LiveRecord>;
const three = { ...held, steps: [...held.steps, { ...carve, after: ['soon'] }] };
const moveBy = (from: LiveRecord, minutes: number, now = NOW) =>
  shiftCook(live(from, now), { minutes, actor: 'person' }, now);

test.each(
  Object.entries(does).flatMap(([name, act]) => [20, -2].map((by) => [name, by, act] as const)),
)(
  'the assistant %s, a person moves the schedule %i minutes, and undoing leaves only that',
  (_name, by, act) => {
    expect(undo(moveBy(act(three), by))).toEqual(moveBy(three, by));
    // The same after two moves, the second a moment later.
    const twice = moveBy(moveBy(act(three), by), 5, early);
    expect(undo(twice, early)).toEqual(moveBy(moveBy(three, by), 5, early));
  },
);

test.each(Object.entries(does))(
  'the assistant moves the schedule and %s, and the two are undone in either order',
  (_name, act) => {
    for (const both of [act(move(three, 20)), move(act(three), 20)]) {
      expect(both.changes).toHaveLength(2);
      expect(undo(undo(both, NOW, 0))).toEqual(three);
      expect(undo(undo(both, NOW, 1))).toEqual(three);
    }
  },
);

test('a confirmed mark still holds back what it did once the move after it is undone', () => {
  const marked = mark(three, { stepId: 'soon', mark: 'skipped' });
  const both = move(marked, 20);
  const confirmed = settleChange(live(both), both.changes[0]?.id ?? '', 'confirm', NOW);
  expect(undo(confirmed)).toEqual({ ...marked, changes: [] });
});

test('undoing a move leaves alone what a person has marked since', () => {
  const act = (from: LiveRecord) => mark(from, { stepId: 'soon', mark: 'done', actor: 'person' });
  expect(apartFromPlaces(undo(act(move(meal, 10))))).toEqual(apartFromPlaces(act(meal)));
});

const dinner = {
  ...{
    ...record,
    courses,
    steps: [
      { ...steam, id: 'fry', end: at(6) },
      {
        ...rest,
        start: at(6),
        end: at(20),
        kind: 'hold',
        after: ['fry'],
        minutes: { min: 5, max: 14, planned: 14 },
      },
      { ...carve, start: at(20), end: at(25), kind: 'action' },
    ] satisfies LiveStep[],
  },
};
const doneAt = (from: LiveRecord, stepId: string, minutes: number) =>
  mark(from, { stepId, mark: 'done', actor: 'person' }, at(minutes));

test.each([5, 20])('a hold begun since a move of %i minutes gives them back when undone', (by) => {
  const begun = doneAt(move(dinner, by), 'fry', 1);
  expect(live(begun, at(2)).steps).toMatchObject([{}, { start: at(1), end: at(20 + by) }, {}]);
  const never = live(doneAt(dinner, 'fry', 1), at(2)).steps;
  expect(live(undo(begun, at(2)), at(2)).steps).toEqual(never);
  expect(never).toMatchObject([{}, { start: at(1), end: at(20) }, { start: at(20) }]);
});

test('a hold that began because its moved time came keeps its start, not its end', () => {
  const undone = undo(move(dinner, 5), at(12));
  expect(undone.steps).toMatchObject([{}, { start: at(11), end: at(20) }, { start: at(20) }]);
});

test('a hold never gives back time that has already passed', () => {
  expect(undo(move(dinner, 10), at(24)).steps[1]).toMatchObject({ start: at(16), end: at(24) });
  expect(undo(move(dinner, 10), at(40)).steps[1]).toMatchObject({ start: at(16), end: at(30) });
});

test('steps marked done since a move do not keep the rest of the meal late', () => {
  const act = (from: LiveRecord) => doneAt(doneAt(from, 'fry', 1), 'rest', 2);
  const undone = live(undo(act(move(dinner, 5)), at(3)), at(3));
  expect(undone.steps).toEqual(live(act(dinner), at(3)).steps);
});

test('undoing a later move leaves only the earlier one a person made straight after', () => {
  expect(undo(moveBy(move(meal, 10), -15))).toEqual(moveBy(meal, -15));
});

test.each<[string, (from: LiveRecord) => LiveRecord]>([
  [
    'marks the step before',
    (from) => mark(from, { stepId: 'keep', mark: 'done', actor: 'person' }),
  ],
  [
    'sets when the step before ends',
    (from) => changeTimer(live(from), { timerId: 'keep', minutes: 7, actor: 'person' }, NOW),
  ],
])('undoing a mark after the schedule has moved, and a person %s, leaves both', (_name, act) => {
  const marked = mark(three, { stepId: 'soon', mark: 'skipped' });
  const undone = undo(act(moveBy(marked, 20)));
  expect(apartFromPlaces(undone)).toEqual(apartFromPlaces(act(moveBy(three, 20))));
});

test('moving by nothing leaves nothing to confirm', () => {
  expect(move(meal, 0)).toEqual(meal);
});

test('undoing a timer that was also marked removes its mark', () => {
  const timer = { text: 'Stir', minutes: 5, actor: 'assistant' } as const;
  const added = addTimer(record, timer, NOW);
  const marked = mark(added.record, { stepId: added.timer.id, mark: 'done' });
  expect(marked.marks).toHaveProperty(added.timer.id);
  expect(undo(marked)).toEqual(record);
});

test('a late step whose times follow the clock is not counted as moved', () => {
  const late: LiveStep = {
    ...{ ...steam, id: 'roast', start: at(-30), end: at(-5), kind: 'probe', after: [] },
    probes: [{ number: 1, label: 'Middle', target: 60 }],
  };
  const cook = running(newRecord({ ...seed, steps: [late, boil] }, at(-30)), noReadings, NOW);
  const moved = shiftCook(cook, { minutes: 10, actor: 'person' }, NOW);
  expect(cook.steps.find(({ id }) => id === 'roast')?.end).not.toBe(late.end);
  expect(stepsMoved(cook, cook.asIf(moved))).toEqual(['boil']);
});

test.each([
  ['start', { start: at(6) }],
  ['end', { end: at(11) }],
])('a step with only a new %s counts as moved', (_, change) => {
  const cookOf = (step: LiveStep) =>
    running(newRecord({ ...seed, steps: [steam, step] }, at(-5)), noReadings, NOW);
  expect(stepsMoved(cookOf(boil), cookOf({ ...boil, ...change }))).toEqual(['boil']);
});

test('a mark keeps the place the step had when it was made, however late it is made or sent', () => {
  const late = mark(record, { stepId: 'steam', mark: 'done', actor: 'person' }, at(20));
  expect(late.marks['steam']).toMatchObject({ at: at(20), was: { at: at(5), begun: true } });
  expect(live(late, at(20)).steps.find(({ id }) => id === 'steam')?.end).toBe(at(20));

  const early = mark(record, { stepId: 'boil', mark: 'done', actor: 'person' }, at(1));
  expect(early.marks['boil']?.was).toMatchObject({ at: at(5), begun: false });

  // Done before it began, with no signal, and heard of once it would have been under way.
  const request = { stepId: 'boil', mark: 'done', by: 'sam', actor: 'person', at: at(1) } as const;
  const sent = markStep(record, request, { now: at(7), readings: noReadings });
  expect(sent.marks['boil']?.was).toMatchObject({ at: at(5), begun: false });

  const changed = mark(late, { stepId: 'steam', mark: 'skipped', actor: 'person' }, at(30));
  expect(changed.marks['steam']).toMatchObject({ mark: 'skipped', was: { at: at(5) } });
});

test('a probe step marked without signal keeps the place it had then, not when it was heard of', () => {
  const made = mark(waiting, { mark: 'done', actor: 'person' }, NOW);
  const request = { stepId: 'roast', mark: 'done', by: 'sam', actor: 'person', at: NOW } as const;
  const sent = markStep(waiting, request, { now: at(20), readings: noReadings });
  expect(sent.marks['roast']?.was).toEqual(made.marks['roast']?.was);
});
