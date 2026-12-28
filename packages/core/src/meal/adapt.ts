import { lookup } from '../lookup.ts';
import type { Problem } from '../problem.ts';
import type { Adaptation, Probe, Recipe, RecipeMap, Step } from '../types.ts';

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Items are found by their id, or for a part by its recipe; otherwise by position from 0. */
const nameOf = (item: unknown) => (isObject(item) ? (item['id'] ?? item['recipe']) : undefined);

function positionOf(list: unknown[], key: string): number {
  const named = list.findIndex((item) => nameOf(item) === key);
  if (named >= 0) return named;
  return /^\d+$/.test(key) && Number(key) < list.length ? Number(key) : -1;
}

/** In each of these, `undefined` means the path leads nowhere. The value it starts from is never changed. */
function replaceInList(list: unknown[], [key = '', ...rest]: string[], value: unknown) {
  const at = positionOf(list, key);
  if (at < 0) return rest.length === 0 && nameOf(value) === key ? [...list, value] : undefined;
  if (rest.length === 0) return value === null ? list.toSpliced(at, 1) : list.with(at, value);
  const inner = replaceIn(list[at], rest, value);
  return inner === undefined ? undefined : list.with(at, inner);
}

function replaceInObject(target: Json, [key = '', ...rest]: string[], value: unknown) {
  if (rest.length > 0) {
    const inner = replaceIn(lookup(target, key), rest, value);
    return inner === undefined ? undefined : { ...target, [key]: inner };
  }
  if (value !== null) return { ...target, [key]: value };
  return Object.fromEntries(Object.entries(target).filter(([name]) => name !== key));
}

function replaceIn(target: unknown, keys: string[], value: unknown): unknown {
  if (Array.isArray(target)) return replaceInList(target, keys, value);
  return isObject(target) ? replaceInObject(target, keys, value) : undefined;
}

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

/** What an adaptation did to make a recipe less safe than it was written. */
export const adaptedSafely = (before: Recipe, after: Recipe): Problem[] =>
  before.steps
    .filter(({ probes = [] }) => probes.some(isGuarded))
    .filter((was) => !after.steps.some((now) => now.id === was.id && isAsSafe(was, now)))
    .map(({ id }) => ({
      path: `recipes/${after.id}/steps/${id}`,
      message: 'an adaptation cannot remove or lower a safe minimum',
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
      before && !FIXED_FIELDS.has(keys[0] ?? '') ? replaceIn(before, keys, value) : undefined;
    if (!before || after === undefined) {
      errors.push({ path: where, message: `"${path}" in "${id}" cannot be changed` });
      return;
    }
    adapted = { ...adapted, [id]: after as Recipe };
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
