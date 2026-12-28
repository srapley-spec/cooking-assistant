/** Builds small invented recipes and plans, and reads timelines, for tests of one rule at a time. */
import {
  buildTimeline,
  type Kitchen,
  type Plan,
  type Recipe,
  type Step,
  type Timeline,
  type TimelineResult,
} from '@cooking-assistant/core';
import { kitchen, recipes } from './index.ts';

function orThrow(result: TimelineResult): Timeline {
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.timeline;
}

export const timelineOf = (plan: Plan, all = recipes, where: Kitchen = kitchen): Timeline =>
  orThrow(buildTimeline(plan, all, where));

export const clock = (iso: string): string => iso.slice(11, 19);

/** When each step starts and ends, by id. */
export const times = ({ steps }: Timeline): Record<string, string[]> =>
  Object.fromEntries(steps.map(({ id, start, end }) => [id, [clock(start), clock(end)]]));

export const recipe = (id: string, steps: Step[], more: Partial<Recipe> = {}): Recipe => ({
  v: 1,
  id,
  name: id,
  source: { title: 'Invented for tests' },
  serves: 6,
  ingredients: [],
  steps,
  ...more,
});

export const timer = (
  id: string,
  minutes: Step['minutes'] & {},
  more: Partial<Step> = {},
): Step => ({
  id,
  text: id,
  kind: 'fixed',
  minutes,
  ...more,
});

/** One course at 12:00 with these dishes. `parts` are recipes that only other recipes use. */
export const serving = (
  dishes: Recipe[],
  more: Partial<Plan> = {},
  where = kitchen,
  parts: Recipe[] = [],
) =>
  buildTimeline(
    {
      v: 1,
      id: 'p',
      date: '2031-01-05',
      kitchen: 'home',
      headCount: 6,
      courses: [
        {
          id: 'c',
          name: 'C',
          serveAt: '2031-01-05T12:00:00+01:00',
          dishes: dishes.map(({ id }) => id),
        },
      ],
      ...more,
    },
    Object.fromEntries([...dishes, ...parts].map((item) => [item.id, item])),
    where,
  );

export const served = (...args: Parameters<typeof serving>): Timeline => orThrow(serving(...args));
