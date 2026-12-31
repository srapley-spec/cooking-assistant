import type { Marks, PlanTimeline } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import contract from '../../../../tests/contracts/i2/plans-timeline-with-amounts.json';
import { plan, recipes } from '../../../../tests/fixtures/index.ts';
import { prepGroups } from './prep-view.ts';

const { timeline, ...rest } = contract.responses.ok.body as unknown as PlanTimeline;
const blocks = (over: Partial<PlanTimeline>) =>
  prepGroups(timeline, {
    ...{ ...rest, marks: {}, started: {}, ...over },
    recipes,
  }).flatMap((group) => group.blocks);
const marksFor = (ids: string[]): Marks =>
  Object.fromEntries(ids.map((id) => [id, { mark: 'done', at: plan.date, by: 'one' }]));

test('steps that wait for one another are started together, named by their dish', () => {
  const found = blocks({});
  expect(found.length).toBeGreaterThan(1);
  expect(found.flatMap(({ rows }) => rows)).toHaveLength(timeline.prep.length);
  expect(found.map(({ timers }) => timers)).toContainEqual({
    kind: 'ready',
    dish: 'Example batch puddings',
  });
});

test('a block that is running leads to the cook, until every step in it is marked', () => {
  const [block] = blocks({});
  if (!block) throw new Error('nothing to do beforehand');
  const ids = block.rows.map(({ row }) => row.id);
  const started = { [block.id]: { cook: 'example', at: plan.date } };
  const timers = (over: Partial<PlanTimeline>) => blocks(over)[0]?.timers;
  expect(timers({ started })).toEqual({ kind: 'running' });
  expect(timers({ started, marks: marksFor(ids) })).toBeNull();
  expect(timers({ marks: marksFor(ids) })).toBeNull();
});

test('blocks about one dish are listed together, and only what is timed can be started', () => {
  const block = (id: string, recipeId: string, kind: 'action' | 'fixed') => {
    const [any] = timeline.prep;
    if (!any) throw new Error('nothing to do beforehand');
    return { ...any, id, recipeId, dishId: recipeId, kind, after: [], when: 'morning' as const };
  };
  const [roast, soup] = ['example-roast', 'example-soup'];
  const prep = [
    block('a', roast, 'action'),
    block('b', soup, 'action'),
    block('c', roast, 'fixed'),
    block('d', roast, 'action'),
  ];
  const early = { ...rest, marks: {}, started: {}, recipes };
  const [, morning] = prepGroups({ prep, steps: [] }, early);
  const shown = morning?.blocks.map(({ rows, timers }) => ({
    ids: rows.map(({ row }) => row.id),
    headings: rows.flatMap(({ row }) => row.heading ?? []),
    timed: timers !== null,
  }));
  expect(shown).toEqual([
    { ids: ['a', 'd'], headings: ['Example roast bird'], timed: false },
    { ids: ['c'], headings: [], timed: true },
    { ids: ['b'], headings: ['Example soup'], timed: false },
  ]);
});
