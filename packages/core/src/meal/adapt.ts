import { lookup } from '../lookup.ts';
import { withValueAt } from '../paths.ts';
import type { Problem } from '../problem.ts';
import type { Adaptation, Probe, Recipe, RecipeMap, Step } from '../types.ts';

const FIXED_FIELDS = new Set(['id', 'v', 'source']);

const isGuarded = ({ safeMinimum, food }: Probe) => (safeMinimum ?? food) !== undefined;

const sameWhen = (one: Step, other: Step) =>
  JSON.stringify(one.when ?? {}) === JSON.stringify(other.when ?? {});

function keepsProbe(was: Probe, now: Probe): boolean {
  const floor = was.safeMinimum ?? -Infinity;
  const isLower = (now.safeMinimum ?? -Infinity) < floor || (now.target ?? Infinity) < floor;
  return now.food === was.food && !isLower;
}

/** The step is still there, still waits for its probes, and none has a lower limit. */
const isAsSafe = (was: Step, now: Step): boolean =>
  now.kind === was.kind &&
  sameWhen(was, now) &&
  (!was.allProbes || now.allProbes === true) &&
  (was.probes ?? [])
    .filter(isGuarded)
    .every((probe) =>
      (now.probes ?? []).some((other) => other.place === probe.place && keepsProbe(probe, other)),
    );

/** Steps a change has made less safe, by lowering or removing a limit the recipe had. */
export const losesSafety = (before: Recipe, after: Recipe): Problem[] =>
  before.steps
    .filter(({ probes = [] }) => probes.some(isGuarded))
    .filter((was) => !after.steps.some((now) => now.id === was.id && isAsSafe(was, now)))
    .map(({ id }) => ({
      path: `steps/${id}`,
      message: 'a change cannot remove or lower a safe minimum',
    }));

export interface Adapted {
  recipes: RecipeMap;
  errors: Problem[];
}

/** The recipes as they are for this meal. The ones passed in are not changed. */
export function adaptRecipes(recipes: RecipeMap, adaptations: readonly Adaptation[]): Adapted {
  const errors: Problem[] = [];
  let adapted = recipes;
  adaptations.forEach(({ recipe: id, path, value }, index) => {
    const where = `adaptations/${index}`;
    const before = lookup(adapted, id);
    const keys = path.split('/');
    const after =
      before && !FIXED_FIELDS.has(keys[0] ?? '') ? withValueAt(before, path, value) : undefined;
    if (!before || after === undefined) {
      errors.push({ path: where, message: `"${path}" in "${id}" cannot be changed` });
      return;
    }
    adapted = { ...adapted, [id]: after };
  });
  return { recipes: adapted, errors };
}

/** Whether an adaptation touched this step, directly or through an ingredient it uses. */
export function isChanged(
  adaptations: readonly Adaptation[],
  recipeId: string,
  step: { id: string; uses?: string[] },
): boolean {
  return adaptations.some(({ recipe, path }) => {
    const [list, item] = path.split('/');
    if (recipe !== recipeId) return false;
    if (list === 'steps') return item === undefined || item === step.id;
    return list === 'ingredients' && (item === undefined || (step.uses ?? []).includes(item));
  });
}
