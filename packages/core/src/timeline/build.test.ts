import { describe, expect, test } from 'vitest';
import worked from '../../../../tests/contracts/core/example-lunch-timeline.json' with { type: 'json' };
import { planFor } from '../../../../tests/fixtures/changes.ts';
import { kitchen, plan, recipes } from '../../../../tests/fixtures/index.ts';
import {
  clock,
  recipe,
  served,
  serving,
  timelineOf,
  timer,
  times,
} from '../../../../tests/fixtures/invent.ts';
import type { Step } from '../types.ts';
import { validatePlan } from '../validate/documents.ts';
import { buildTimeline } from './build.ts';
import { findClashes } from './clashes.ts';

describe('the worked example', () => {
  const timeline = timelineOf(plan);

  test('every step is at the time worked out by hand', () => {
    const rows = timeline.steps.map(({ id, start, end }) => ({
      id,
      start: clock(start),
      end: clock(end),
    }));
    expect(rows).toEqual(worked.steps.map(({ id, start, end }) => ({ id, start, end })));
    expect(timeline.prep.map(({ id }) => id)).toEqual(worked.prep);
  });

  test('forecasts and changed steps are marked, and nothing else is', () => {
    const marked = (key: 'estimated' | 'changed') => ({
      code: timeline.steps.filter((step) => step[key]).map(({ id }) => id),
      hand: worked.steps.filter((step) => step[key]).map(({ id }) => id),
    });
    for (const { code, hand } of [marked('estimated'), marked('changed')]) {
      expect(code).toEqual(hand);
    }
  });

  test('it works, so there are no clashes and nothing to notice', () => {
    expect(findClashes(timeline.steps, kitchen)).toEqual([]);
    expect(timeline.notices).toEqual([]);
  });

  test('the recipes are not changed by the plan', () => {
    const before = JSON.stringify(recipes);
    timelineOf(plan);
    expect(JSON.stringify(recipes)).toBe(before);
  });

  test('the two probes are given numbers, and the split options their head counts', () => {
    const step = (id: string) => timeline.steps.find((other) => other.id.endsWith(id));
    expect(step('roast/roast')?.probes.map(({ number }) => number)).toEqual([1, 2]);
    expect(step('/steam-soft')?.options).toEqual([
      { choiceId: 'doneness', optionId: 'soft', label: 'Soft', headCount: 2 },
    ]);
  });
});

test('a step says which foods it sears, so that a cook can notice when it is skipped', () => {
  const steps = [timer('sear', 5, { sears: ['example-whole-joint'] }), timer('rest', 5)];
  const { steps: rows } = served([recipe('d', steps)]);
  expect(rows.map(({ sears }) => sears)).toEqual([['example-whole-joint'], undefined]);
});

test('a probe says how long its food has to stay hot, when the food-safety table does', () => {
  const holds = (holdMinutes?: number) => {
    const food = { minimum: 70, source: 'Invented', ...(holdMinutes && { holdMinutes }) };
    const probes = [
      { place: 'middle', food: 'bird', target: 75 },
      { place: 'air', target: 30, safeMinimum: 20 },
    ];
    const roast: Step = { id: 'roast', text: 'Roast', kind: 'probe', minutes: 60, probes };
    const foodSafety = { v: 1 as const, foods: { bird: food } };
    const dish = recipe('d', [roast]);
    const built = buildTimeline(planFor(dish), { d: dish }, kitchen, { foodSafety });
    return built.ok ? built.timeline.steps[0]?.probes.map(({ hold }) => hold) : built.errors;
  };
  expect(holds(2)).toEqual([{ minimum: 70, minutes: 2 }, undefined]);
  expect(holds()).toEqual([undefined, undefined]);
});

describe('leaving things out', () => {
  test('a dish that is not in the plan has no steps, and the others do not move', () => {
    const courses = plan.courses.map((course) => ({
      ...course,
      dishes: course.dishes.filter((id) => id !== 'example-steamed-veg'),
    }));
    const { 'example-roast/carve': carve, ...rest } = times(timelineOf({ ...plan, courses }));
    expect(carve).toEqual(['13:15:00', '13:25:00']);
    expect(Object.keys(rest).filter((id) => id.includes('carrots'))).toEqual([]);
  });

  test('an option nobody wants has no steps, and is no longer waited for', () => {
    const choices = { 'example-steamed-carrots': { doneness: { crunchy: 6 }, glaze: 'plain' } };
    const found = times(timelineOf({ ...plan, choices }));
    const carrots = 'example-steamed-veg/example-steamed-carrots';
    expect(found[`${carrots}/steam-soft`]).toBeUndefined();
    expect(found[`${carrots}/cut`]).toEqual(['13:10:00', '13:18:00']);
  });

  test('a dish nobody is having has no steps, and the plan says so', () => {
    const choices = { 'example-steamed-carrots': { doneness: { soft: 0 }, glaze: 'plain' } };
    const { steps, notices } = timelineOf({ ...plan, choices });
    expect(steps.filter(({ id }) => id.includes('carrots'))).toEqual([]);
    expect(notices).toMatchObject([{ kind: 'nobody-having', recipeId: 'example-steamed-carrots' }]);
  });

  test('a choice nobody made uses the first option, and says so', () => {
    const { notices } = timelineOf({ ...plan, choices: {} });
    expect(notices.map(({ kind }) => kind)).toEqual(['choice-assumed', 'choice-assumed']);
    expect(notices[1]?.message).toBe(
      'Example steamed carrots: "Glaze" was not chosen, so this plan uses "Plain".',
    );
  });
});

describe('what cannot be planned is refused, with reasons', () => {
  const adapted = (path: string, value: unknown) =>
    buildTimeline(
      { ...plan, adaptations: [{ recipe: 'example-roast', path, value, reason: 'Invented' }] },
      recipes,
      kitchen,
    );

  test.each<[string, string, unknown]>([
    ['a target below the safe minimum', 'steps/roast/probes/0/target', 60],
    ['a lower safe minimum', 'steps/roast/probes/0/safeMinimum', 60],
    ['fewer probes', 'steps/roast/probes/0', null],
    ['ending at the first probe', 'steps/roast/allProbes', false],
    ['a timer in place of the probes', 'steps/roast/kind', 'fixed'],
    ['no probe step at all', 'steps/roast', null],
    ['a path that leads nowhere', 'steps/grill/minutes', 5],
    ['a different id', 'id', 'other'],
  ])('an adaptation to %s', (_, path, value) => {
    expect(adapted(path, value).ok).toBe(false);
    const adaptations = [{ recipe: 'example-roast', path, value, reason: 'Invented' }];
    expect(validatePlan({ ...plan, adaptations }, { recipes }).ok).toBe(false);
  });

  test('a safe adaptation is applied: a higher target, a step removed, a step added', () => {
    expect(adapted('steps/roast/probes/0/target', 80).ok).toBe(true);
    expect(adapted('steps/crisp', null).ok).toBe(true);
    const step = timer('baste', 5, { after: ['heat'] });
    const result = adapted('steps/baste', step);
    expect(
      result.ok && result.timeline.steps.find(({ stepId }) => stepId === 'baste')?.changed,
    ).toBe(true);
  });

  test('a recipe that is not valid', () => {
    const result = serving([recipe('d', [timer('one', 0)])]);
    expect(result).toMatchObject({ ok: false, errors: [{ path: 'recipes/d/steps/0/minutes' }] });
  });

  test('a dish that does not exist', () => {
    expect(buildTimeline(plan, {}, kitchen).ok).toBe(false);
  });
});
