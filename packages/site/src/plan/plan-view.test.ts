import type { BrokenNeed, Household, PlanTimeline } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import contract from '../../../../tests/contracts/i2/plans-timeline-with-amounts.json';
import { plan, recipes } from '../../../../tests/fixtures/index.ts';
import people from '../../../../tests/private-examples/household.json';
import { needsInWords } from '../meal/needs-in-words.ts';
import { toPlanView, type PlanView } from './plan-view.ts';

const timeline = contract.responses.ok.body as unknown as PlanTimeline;
const household = people as Household;
const view = (over: Partial<PlanTimeline> = {}, eaten = plan, statuses = {}) =>
  toPlanView({
    ...timeline,
    ...over,
    plan: eaten,
    name: 'Example lunch',
    recipes,
    needLines: [],
    leftOut: null,
    statuses,
    today: plan.date,
  });
const rowsIn = ({ groups }: PlanView, label?: string) =>
  groups
    .filter((group) => label === undefined || group.label === label)
    .flatMap(({ blocks }) => blocks.flatMap(({ rows }) => rows));
const rowsOf = (label: string) => rowsIn(view(), label);

test('every step the Worker sent is on the plan, each once', () => {
  const ids = rowsIn(view()).map(({ row }) => row.id);
  expect(ids).toHaveLength(timeline.timeline.prep.length + timeline.timeline.steps.length);
  expect(new Set(ids).size).toBe(ids.length);
});

test('a step says what it needs, what it uses, and what to do when it ends', () => {
  const simmer = rowsOf('On the day').find(({ row }) => row.id === 'example-soup/simmer');
  expect(simmer?.row.tags).toEqual(['Hob']);
  expect(simmer?.details).toMatchObject({
    dish: 'Example soup',
    facts: ['20 min'],
    then: 'Take the soup off the hob.',
  });
  expect(simmer?.details.needs).toEqual(['4½ leeks, in all', '1200ml stock']);
});

test('a row says how much goes in without being opened, once for each ingredient', () => {
  const needs = (id: string) => rowsIn(view()).find(({ row }) => row.id === id)?.row.needs;
  expect(needs('example-soup/chop')).toEqual(['4½ leeks, in all']);
  expect(needs('example-soup/simmer')).toEqual(['1200ml stock']);
});

test('a row says how hot the oven is, and leaves the notes about it for the details', () => {
  const setting = { mode: 'fan', temperature: 160, note: 'Unless the packet says otherwise.' };
  const steps = timeline.timeline.steps.map((step) =>
    step.id === 'example-roast/heat' ? { ...step, setting } : step,
  );
  const heat = rowsIn(view({ timeline: { ...timeline.timeline, steps } })).find(
    ({ row }) => row.id === 'example-roast/heat',
  );
  expect(heat?.row.tags).toContain('160°C fan');
  expect(heat?.details.facts).toContain('160°C fan Unless the packet says otherwise.');
});

test('only steps before the day can be marked here, and a mark shows on its row', () => {
  const [early] = timeline.timeline.prep;
  const id = early?.id ?? '';
  const marked = view({ marks: { [id]: { mark: 'skipped', at: plan.date, by: 'one' } } });
  const rows = rowsIn(marked);
  expect(rows.filter((step) => step.marked)).toHaveLength(timeline.timeline.prep.length);
  expect(rows.find(({ row }) => row.id === id)).toMatchObject({
    row: { flag: { text: 'Skipped' } },
    marked: { finished: true },
  });
});

test('a time that is only an estimate looks like one', () => {
  const roast = rowsOf('On the day').find(({ row }) => row.id === 'example-roast/roast');
  expect(roast?.row.clock).toMatch(/^~/);
});

test('what does not work is kept apart from what is worth knowing', () => {
  const clash = { stepIds: [], kind: 'capacity', message: 'Two at once' };
  const clashes = [
    { ...clash, severity: 'clash' },
    { ...clash, severity: 'warning', message: 'A gap' },
  ] as unknown as PlanTimeline['clashes'];
  expect(view({ clashes })).toMatchObject({ clashes: ['Two at once'], warnings: ['A gap'] });
});

test('a known danger comes first, and recipes that do not say are gathered but all named', () => {
  const danger: BrokenNeed = {
    needId: 'robin-celery',
    who: 'robin',
    recipeId: 'example-soup',
    kind: 'contains',
    term: 'celery',
    message: 'Example soup contains celery. Robin can’t have it.',
  };
  const lines = needsInWords([...timeline.needs, danger], household, recipes);
  expect(lines).toHaveLength(3);
  expect(lines[0]).toBe(danger.message);
  for (const { recipeId } of timeline.needs) {
    expect(lines[1]).toContain(recipes[recipeId]?.name);
  }
  expect(lines[2]).toMatch(/^Book club, vegetarian:/);
});

test('a course eaten after midnight says which day that is', () => {
  const serveAt = new Date('2031-01-06T00:15').toISOString();
  const courses = plan.courses.map((course, at) => (at === 0 ? course : { ...course, serveAt }));
  expect(view({}, { ...plan, courses }).title).toBe('Eat at 00:15 on Monday 6 January');
  expect(view().title).not.toContain('January');
});

test('while the meal is cooked, its plan shows how far each step has got', () => {
  const id = 'example-soup/simmer';
  const rows = rowsIn(view({}, plan, { [id]: 'done' }), 'On the day');
  expect(rows.find(({ row }) => row.id === id)?.row).toMatchObject({
    flag: { text: 'Done' },
    quiet: true,
  });
  expect(rows.filter(({ row }) => row.flag.text === 'Done')).toHaveLength(1);
});

test('the steps of the day are under the dish that they are for', () => {
  const rows = rowsOf('On the day');
  expect(rows[0]?.row.heading).toBe('Example roast bird');
  const layTable = rows.find(({ row }) => row.id === 'extra/lay-table');
  expect(layTable?.row.heading).toBe('Also');
  expect(rows.filter(({ row }) => row.heading === undefined).length).toBeGreaterThan(0);
});
