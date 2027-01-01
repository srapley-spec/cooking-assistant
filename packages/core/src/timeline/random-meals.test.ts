/** Hundreds of invented meals, the same ones every run, to try combinations nobody thought of. */
import { expect, test } from 'vitest';
import { kitchen } from '../../../../tests/fixtures/index.ts';
import { recipe, served, serving } from '../../../../tests/fixtures/invent.ts';
import type { Recipe, Step } from '../types.ts';
import { findClashes, type ClashKind } from './clashes.ts';
import { endStepAt } from './retime.ts';

const MEALS = 600;
/** It takes under a second alone, but several when every other check runs beside it. */
const TIME_LIMIT_MS = 30_000;

/** The planner may leave these for a person. Anything else means that it broke its own rules. */
const EXPECTED: readonly ClashKind[] = [
  'gap',
  'equipment-setting',
  'equipment-mode',
  'no-probe-free',
  'too-many-hands',
];

/** Numbers that look random and are the same for the same seed (the "mulberry32" method). */
function randomFrom(seed: number) {
  let state = seed;
  return (below: number) => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) % below;
  };
}
type Random = ReturnType<typeof randomFrom>;

const EQUIPMENT = ['small-oven', 'small-oven', 'main-oven'] as const;

function inventStep(random: Random, index: number): Step {
  const minutes = 5 * (1 + random(8));
  const step: Step = { id: `s${index}`, text: `s${index}`, kind: 'fixed', minutes };
  const equipment = EQUIPMENT[random(4)];
  const isHold = random(3) === 0;
  return {
    ...step,
    ...(isHold ? { kind: 'hold', maxMinutes: minutes + 5 * random(12) } : {}),
    ...(equipment ? { equipment, setting: { temperature: 150 + 50 * random(2) } } : {}),
    ...(index > 1 && random(3) === 0 ? { after: [`s${random(index)}`, `s${random(index)}`] } : {}),
  };
}

const inventDish = (random: Random, id: string): Recipe =>
  recipe(
    id,
    Array.from({ length: 2 + random(5) }, (_, index) => inventStep(random, index)),
  );

test(
  'no invented meal loses a step, overfills equipment, breaks an order or a hold',
  () => {
    const random = randomFrom(20310105);
    for (let meal = 0; meal < MEALS; meal += 1) {
      const dishes = ['a', 'b', 'c'].slice(0, 2 + random(2)).map((id) => inventDish(random, id));
      const { steps } = served(dishes);
      expect(steps).toHaveLength(dishes.flatMap((dish) => dish.steps).length);
      const broken = findClashes(steps, kitchen).filter(({ kind }) => !EXPECTED.includes(kind));
      expect(broken, `meal ${meal}`).toEqual([]);
    }
  },
  TIME_LIMIT_MS,
);

/** Half the steps that are not holds become something done by hand. */
const withHands = (random: Random, dish: Recipe): Recipe => ({
  ...dish,
  steps: dish.steps.map((step): Step => {
    if (step.kind !== 'fixed' || random(2) === 0) return step;
    const { minutes, ...rest } = step;
    return { ...rest, kind: 'action', activeMinutes: Number(minutes) };
  }),
});

test(
  'no invented meal plans more by hand at once than people cooking, or changes when a step ends on time',
  () => {
    const random = randomFrom(20310107);
    for (let meal = 0; meal < MEALS; meal += 1) {
      const cooks = 1 + random(3);
      const dishes = ['a', 'b', 'c']
        .slice(0, 2 + random(2))
        .map((id) => withHands(random, inventDish(random, id)));
      const { steps } = served(dishes, { cooks });
      expect(steps).toHaveLength(dishes.flatMap((dish) => dish.steps).length);
      const kinds = findClashes(steps, kitchen, { cooks }).map(({ kind }) => kind);
      expect(kinds, `meal ${meal}`).not.toContain('too-many-hands');
      expect(
        kinds.filter((kind) => !EXPECTED.includes(kind)),
        `meal ${meal}`,
      ).toEqual([]);
      for (const { id, end } of steps) {
        const after = endStepAt(steps, kitchen, { stepId: id, at: end });
        expect(after, `meal ${meal}, ${id} ended on time`).toEqual(steps);
      }
    }
  },
  TIME_LIMIT_MS,
);

const TIMES = ['day-before', 'morning'] as const;

/** Some steps have to be early, and some can be. */
function withPrep(random: Random, dish: Recipe): Recipe {
  const steps = dish.steps.map((step): Step => {
    const to = TIMES[random(8)];
    const ahead = TIMES[random(4)];
    if (to) return { ...step, anchor: { to, only: true } };
    return ahead ? { ...step, ahead } : step;
  });
  return { ...dish, steps };
}

test(
  'a meal that works still works, with every step, whenever its prep is done',
  () => {
    const random = randomFrom(20310106);
    let moved = 0;
    for (let meal = 0; meal < MEALS; meal += 1) {
      const dish = withPrep(random, inventDish(random, 'a'));
      const before = serving([dish]);
      if (!before.ok) continue;
      for (const ahead of TIMES) {
        const { prep, steps } = served([dish], { ahead });
        expect(prep.length + steps.length, `meal ${meal}`).toBe(dish.steps.length);
        const isOffered = before.timeline.canGetAhead?.includes(ahead) === true;
        const hasMoved = prep.length > before.timeline.prep.length;
        if (isOffered) expect(hasMoved, `meal ${meal}`).toBe(true);
        if (hasMoved) moved += 1;
      }
    }
    expect(moved).toBeGreaterThan(MEALS / 10);
  },
  TIME_LIMIT_MS,
);
