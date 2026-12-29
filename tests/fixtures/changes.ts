/** Invented recipes and the changes a meal makes to them, for tests of what a change may do. */
import { validatePlan } from '../../packages/core/src/validate/documents.ts';
import type { Plan, Probe, Recipe, Step } from '../../packages/core/src/types.ts';
import { foodSafety, plan } from './index.ts';

export const meat: Probe = { place: 'middle', target: 75, safeMinimum: 75 };

/** A step that a probe ends. */
export const probed = (id: string, more: Partial<Step> = {}): Step => ({
  id,
  text: id,
  kind: 'probe',
  minutes: 30,
  probes: [meat],
  ...more,
});

/** A plan for one dish, with these changes to it for the meal. */
export const planFor = (dish: Recipe, changes: Record<string, unknown> = {}): Plan => ({
  ...plan,
  courses: plan.courses.slice(0, 1).map((course) => ({ ...course, dishes: [dish.id] })),
  choices: {},
  extraRows: [],
  adaptations: Object.entries(changes).map(([path, value]) => ({
    recipe: dish.id,
    path,
    value,
    reason: 'Invented',
  })),
});

export const accepts = (dish: Recipe, changes: Record<string, unknown>) =>
  validatePlan(planFor(dish, changes), { recipes: { [dish.id]: dish }, foodSafety }).ok;
