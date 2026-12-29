import { expect, test } from 'vitest';
import { kitchen } from '../../../../tests/fixtures/index.ts';
import genericKitchen from '../generic-kitchen.ts';
import { duration } from '../minutes.ts';
import { findClashes, type ClashOptions } from './clashes.ts';
import type { TimelineStep } from './types.ts';

const at = (clock: string) => `2031-01-05T${clock}:00+00:00`;
const row = (
  id: string,
  start: string,
  end: string,
  more: Partial<TimelineStep> = {},
): TimelineStep => ({
  id,
  recipeId: 'r',
  dishId: 'r',
  courseId: 'c',
  stepId: id,
  text: id,
  detail: [],
  kind: 'fixed',
  minutes: duration(10),
  options: [],
  probes: [],
  allProbes: false,
  after: [],
  changed: false,
  certainty: 'confirmed',
  estimated: false,
  start: at(start),
  end: at(end),
  ...more,
});
const kinds = (steps: TimelineStep[], options?: ClashOptions, where = kitchen) =>
  findClashes(steps, where, options).map(({ kind }) => kind);

test('one piece of equipment needed twice at once is a clash; one after the other is not', () => {
  const equipment = 'small-oven';
  const first = row('a', '10:00', '10:30', { equipment });
  expect(findClashes([first, row('b', '10:20', '10:50', { equipment })], kitchen)).toEqual([
    {
      kind: 'equipment-full',
      severity: 'clash',
      equipment,
      stepIds: ['a', 'b'],
      message: 'Small oven is needed for 2 things at once: “a”, “b”',
    },
  ]);
  expect(kinds([first, row('b', '10:30', '10:50', { equipment })])).toEqual([]);
});

test('a crowd is reported once, at its largest', () => {
  const equipment = 'small-oven';
  const steps = [
    row('a', '10:00', '11:00', { equipment }),
    row('b', '10:10', '10:50', { equipment }),
    row('c', '10:20', '10:40', { equipment }),
  ];
  expect(findClashes(steps, kitchen).map(({ stepIds }) => stepIds)).toEqual([['a', 'b', 'c']]);
});

test('equipment missing from the home list is a warning; away it is assumed', () => {
  const step = row('a', '10:00', '10:30', { equipment: 'fryer' });
  expect(kinds([step])).toEqual(['equipment-unknown']);
  expect(kinds([step], {}, genericKitchen)).toEqual([]);
});

test('a setting the oven does not have is a clash; one nobody listed is not', () => {
  const setting = { mode: 'steam' };
  expect(kinds([row('a', '10:00', '10:30', { equipment: 'main-oven', setting })])).toEqual([
    'equipment-mode',
  ]);
  expect(kinds([row('a', '10:00', '10:30', { equipment: 'small-oven', setting })])).toEqual([]);
});

test('a gap is a clash after a timer and only a warning after an action', () => {
  const after = row('b', '10:40', '10:50', { after: ['a'] });
  const gap = (kind: TimelineStep['kind']) =>
    findClashes([row('a', '10:00', '10:30', { kind }), after], kitchen);
  expect(gap('fixed')).toMatchObject([{ kind: 'gap', severity: 'clash', minutes: 10 }]);
  expect(gap('action')).toMatchObject([{ kind: 'gap', severity: 'warning', minutes: 10 }]);
});

test('a step that ends when it is due still has a gap after it', () => {
  const first = row('a', '10:00', '10:30', { dueBy: at('10:30') });
  const next = (more: Partial<TimelineStep>) =>
    row('b', '10:40', '10:50', { after: ['a'], ...more });
  expect(findClashes([first, next({})], kitchen)).toMatchObject([
    { kind: 'gap', stepIds: ['a'], minutes: 10 },
  ]);
  expect(kinds([first, next({ dueBy: at('10:50') })])).toEqual(['gap']);
  expect(kinds([row('a', '10:00', '10:30', { dueBy: at('10:35') })])).toEqual(['gap']);
});

test('a step that starts too soon, or ends too late, is a clash', () => {
  const early = row('b', '10:20', '10:50', { after: ['a'] });
  expect(findClashes([row('a', '10:00', '10:30'), early], kitchen)).toMatchObject([
    { kind: 'out-of-order', stepIds: ['a', 'b'], minutes: 10 },
  ]);
  expect(kinds([row('a', '10:00', '10:30', { dueBy: at('10:25') })])).toEqual(['late']);
});

test('more things to do than people cooking is a warning', () => {
  const steps = ['a', 'b', 'c'].map((id) => row(id, '10:00', '10:10', { kind: 'action' }));
  expect(findClashes(steps, kitchen)).toMatchObject([
    { kind: 'too-many-hands', severity: 'warning' },
  ]);
  expect(kinds(steps, { cooks: 3 })).toEqual([]);
  expect(kinds(steps.slice(0, 2), { cooks: 1 })).toEqual(['too-many-hands']);
});

test('a plan that should have started already says how late it is', () => {
  const steps = [row('a', '10:00', '10:10'), row('b', '10:30', '10:40')];
  expect(findClashes(steps, kitchen, { now: at('10:15') })).toMatchObject([
    { kind: 'already-passed', stepIds: ['a'], minutes: 15 },
  ]);
  expect(kinds(steps, { now: at('10:00') })).toEqual([]);
});
