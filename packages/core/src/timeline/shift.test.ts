import { expect, test } from 'vitest';
import { kitchen, plan, recipes } from '../../../../tests/fixtures/index.ts';
import { buildTimeline } from './build.ts';
import { findClashes } from './clashes.ts';
import { shift } from './shift.ts';
import type { TimelineStep } from './types.ts';

const built = buildTimeline(plan, recipes, kitchen);
const steps = built.ok ? built.timeline.steps : [];
const startOf = (rows: TimelineStep[], id: string) =>
  rows.find((step) => step.id === id)?.start.slice(11, 16);
const find = (rows: TimelineStep[], id: string) => {
  const step = rows.find((row) => row.id === id);
  if (!step) throw new Error(id);
  return step;
};
const CARVE = 'example-roast/carve';
const REST = 'example-roast/rest';

test('every later step moves with its due time, and nothing earlier does', () => {
  const later = shift(steps, 10, { fromStepId: REST });
  expect(startOf(later, 'example-roast/crisp')).toBe('12:30');
  expect(startOf(later, REST)).toBe('12:55');
  expect(find(later, CARVE)).toMatchObject({
    start: '2031-01-05T13:25:00+00:00',
    dueBy: '2031-01-05T13:35:00+00:00',
  });
  expect(findClashes(later, kitchen)).toMatchObject([
    { kind: 'gap', stepIds: ['example-roast/crisp'], minutes: 10 },
  ]);
});

test('a marked step never moves, whatever it is marked', () => {
  const marks = { [CARVE]: { mark: 'done' }, 'example-steamed-veg/serve': { mark: 'skipped' } };
  const later = shift(steps, 10, { marks });
  expect(find(later, CARVE)).toEqual(find(steps, CARVE));
  expect(startOf(later, 'example-steamed-veg/serve')).toBe('13:28');
  expect(startOf(later, 'example-soup/chop')).toBe('12:05');
});

test('a hold under way stretches to meet what follows it, and says when it cannot', () => {
  const later = shift(steps, 20, { fromStepId: CARVE });
  expect(find(later, REST)).toMatchObject({
    start: find(steps, REST).start,
    end: '2031-01-05T13:35:00+00:00',
  });
  expect(findClashes(later, kitchen).map(({ kind }) => kind)).not.toContain('hold-too-long');
  expect(findClashes(shift(steps, 50, { fromStepId: CARVE }), kitchen)).toContainEqual(
    expect.objectContaining({ kind: 'hold-too-long', stepIds: [REST], minutes: 5 }),
  );
});

test('moving earlier can leave a hold too short', () => {
  const earlier = shift(steps, -10, { fromStepId: CARVE });
  expect(findClashes(earlier, kitchen)).toContainEqual(
    expect.objectContaining({ kind: 'hold-too-short', stepIds: [REST], minutes: 10 }),
  );
});

test('two shifts add up, and one there and back changes nothing', () => {
  expect(shift(shift(steps, 5), 7)).toEqual(shift(steps, 12));
  expect(shift(shift(steps, 5), -5)).toEqual(steps);
});

test('from the last step, only the last step moves', () => {
  const later = shift(steps, 5, { fromStepId: 'example-steamed-veg/serve' });
  expect(later.filter((step, index) => step.start !== steps[index]?.start)).toHaveLength(1);
});

test('a step that does not exist is refused', () => {
  expect(() => shift(steps, 5, { fromStepId: 'gone' })).toThrow('gone');
});

test('a marked hold keeps its end, and no hold ends before it starts', () => {
  const marks = { [REST]: { mark: 'done' } };
  const later = shift(steps, 20, { fromStepId: CARVE, marks });
  expect(find(later, REST)).toEqual(find(steps, REST));
  const earlier = find(shift(steps, -45, { fromStepId: CARVE }), REST);
  expect(earlier.end).toBe(earlier.start);
});

test('two steps left with one probe after a move are a clash', () => {
  const probes = [{ place: 'middle', target: 70, number: 1 }];
  const [one, two] = [
    { ...find(steps, CARVE), id: 'one', after: [], probes },
    { ...find(steps, CARVE), id: 'two', after: [], probes },
  ];
  const apart = [one, ...shift([two], 30)];
  const kinds = (rows: TimelineStep[]) =>
    findClashes(rows, kitchen).map(({ kind, stepIds }) => [kind, ...stepIds]);
  expect(kinds(apart).flat()).not.toContain('probe-shared');
  expect(kinds(shift(apart, -25, { fromStepId: 'two' }))).toContainEqual([
    'probe-shared',
    'one',
    'two',
  ]);
});

test('a step said to be under way stays, whatever its planned time, and a hold stretches', () => {
  const at = (minute: number) => new Date(Date.UTC(2031, 0, 5, 12, minute)).toISOString();
  const row = (
    id: string,
    kind: 'fixed' | 'hold',
    start: number,
    end: number,
    after: string[],
  ) => ({
    ...{ id, kind, after },
    start: at(start),
    end: at(end),
  });
  const rows = [
    row('bake', 'fixed', 0, 10, []),
    row('rest', 'hold', 10, 20, ['bake']),
    row('serve', 'fixed', 20, 25, ['rest']),
  ];
  const moved = shift(rows, 5, { underWay: new Set(['bake', 'rest']) });
  expect(moved.map(({ start, end }) => [Date.parse(start), Date.parse(end)])).toEqual(
    [
      [0, 10],
      [10, 25],
      [25, 30],
    ].map((slot) => slot.map((minute) => Date.parse(at(minute)))),
  );
});
