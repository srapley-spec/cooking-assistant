/** Food that is safe because it was seared, not because of how hot its middle got. */
import { doingsOf, waitsOn } from '../timeline/doings.ts';
import type { Recipe, Step } from '../types.ts';
import type { Selection } from './choose.ts';

/** A recipe with more ways of making it than this is refused, not half checked. */
const MOST_WAYS = 500;

type Choice = NonNullable<Recipe['choices']>[number];

/** The sets of options one meal can have: one of them, or any mixture if people can differ. */
function mixtures({ options, split }: Choice): string[][] {
  if (!split) return options.map(({ id }) => [id]);
  const all = options.reduce<string[][]>(
    (sets, { id }) => [...sets, ...sets.map((set) => [...set, id])],
    [[]],
  );
  return all.filter((set) => set.length > 0);
}

/** Every way of making a recipe that changes its steps, or nothing if there are too many. */
function waysToMake({ choices = [], steps }: Recipe): Selection[] | undefined {
  const matters = ({ id }: Choice) => steps.some(({ when }) => when && Object.hasOwn(when, id));
  let ways: Selection[] = [{}];
  for (const choice of choices.filter(matters)) {
    const count = choice.split ? 2 ** choice.options.length - 1 : choice.options.length;
    if (ways.length * count > MOST_WAYS) return undefined;
    const chosen = mixtures(choice).map((set) => Object.fromEntries(set.map((id) => [id, 1])));
    ways = ways.flatMap((way) => chosen.map((options) => ({ ...way, [choice.id]: options })));
  }
  return ways;
}

/** The steps as the planner orders them, so that this cannot disagree with the plan. */
const madeThisWay = (recipe: Recipe, way: Selection) =>
  doingsOf({ recipe, path: [recipe.id] }, way, new Map());

/** Whether, made this way, a step waits for one of some others every time it is done. */
function waitsFor(recipe: Recipe, way: Selection, id: string, others: (step: Step) => boolean) {
  const doings = madeThisWay(recipe, way);
  const wanted = doings.filter(({ step }) => step.id !== id && others(step));
  return doings
    .filter(({ step }) => step.id === id)
    .every((doing) => wanted.some((other) => waitsOn(doings, doing.id, other.id)));
}

/** Whether a food has always been seared by the time a step is done, whatever the plan chooses. */
export function isSearedBefore(recipe: Recipe, { id }: Step, food: string): boolean {
  const hasSeared = ({ sears = [] }: Step) => sears.includes(food);
  if (!recipe.steps.some(hasSeared)) return false;
  return waysToMake(recipe)?.every((way) => waitsFor(recipe, way, id, hasSeared)) ?? false;
}

/** How many times a step is done when the recipe is made this way. */
const timesDone = (recipe: Recipe, way: Selection, id: string) =>
  madeThisWay(recipe, way).filter(({ step }) => step.id === id).length;

interface Ids {
  measured: string;
  seared: string;
}

/** Whether, made this way, a step that measures the food relies on its searing as much as before. */
function reliesAsBefore(before: Recipe, after: Recipe, way: Selection, ids: Ids) {
  const { measured, seared } = ids;
  const isIt = ({ id }: Step) => id === seared;
  const times = (recipe: Recipe, id: string) => timesDone(recipe, way, id);
  if (!waitsFor(before, way, measured, isIt)) return true;
  return (
    waitsFor(after, way, measured, isIt) &&
    times(after, measured) * times(before, seared) <= times(before, measured) * times(after, seared)
  );
}

/**
 * Whether a change leaves a step that sears food as safe as it was. It must still sear the same
 * food. Whatever measured that food after it, still does, and is not done more often for each
 * searing. Another step that says it sears does not stand in for it.
 */
export function keepsSearing(was: Step, before: Recipe, after: Recipe): boolean {
  const { id, sears = [], when = {} } = was;
  const now = after.steps.find((step) => step.id === id);
  if (!now || JSON.stringify(now.when ?? {}) !== JSON.stringify(when)) return false;
  if (!sears.every((food) => now.sears?.includes(food))) return false;
  const measuresIt = ({ probes = [] }: Step) =>
    probes.some(({ food }) => food !== undefined && sears.includes(food));
  const checks = before.steps.filter(measuresIt);
  return (
    waysToMake(after)?.every((way) =>
      checks.every((check) =>
        reliesAsBefore(before, after, way, { measured: check.id, seared: id }),
      ),
    ) ?? false
  );
}
