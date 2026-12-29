import type { Marks, PlanTimeline } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import contract from '../../../../tests/contracts/i2/plans-timeline.json';
import { plan, recipes } from '../../../../tests/fixtures/index.ts';
import { stepNeeds } from '../meal/step-needs.ts';
import { prepGroups } from './prep-view.ts';

const { timeline, ...rest } = contract.responses.ok.body as unknown as PlanTimeline;
const { prep } = timeline;
const blocks = (over: Partial<PlanTimeline>) =>
  prepGroups(prep, {
    ...{ ...rest, marks: {}, started: {}, ...over },
    ...{ recipes, neededFor: stepNeeds(plan, recipes) },
  }).flatMap((group) => group.blocks);
const marksFor = (ids: string[]): Marks =>
  Object.fromEntries(ids.map((id) => [id, { mark: 'done', at: plan.date, by: 'one' }]));

test('steps that wait for one another are started together, named by their dish', () => {
  const found = blocks({});
  expect(found.length).toBeGreaterThan(1);
  expect(found.flatMap(({ rows }) => rows)).toHaveLength(prep.length);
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
