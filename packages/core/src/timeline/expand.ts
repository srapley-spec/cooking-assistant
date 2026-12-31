/** Turns a resolved dish into the steps to be placed, its parts' first. */
import { lookup } from '../lookup.ts';
import { isChanged } from '../meal/adapt.ts';
import { chosenOptions, type Selection } from '../meal/choose.ts';
import type { Dish, Meal } from '../meal/meal.ts';
import { scaledFor } from '../meal/ingredients.ts';
import type { ServedRecipe } from '../meal/eaters.ts';
import { flatten } from '../meal/resolve.ts';
import type { ScaledIngredient } from '../meal/scale.ts';
import { stepIngredients } from '../meal/step-ingredients.ts';
import { stepDuration } from '../minutes.ts';
import { minutesToMs, toMs } from '../time.ts';
import type { Kitchen, RecipeMap, Step } from '../types.ts';
import { doingsOf, type Doing } from './doings.ts';
import { findEquipment } from './kitchen.ts';
import type { Node } from './node.ts';
import { topicsOf } from './topics.ts';
import type { PlannedStep } from './types.ts';

/** The fields a row has only when its step does. */
function optionalFields({ step, batch }: Doing, kitchen: Kitchen): Partial<PlannedStep> {
  const { endText, maxMinutes, equipment, setting, sears } = step;
  return {
    ...(endText !== undefined ? { endText } : {}),
    ...(maxMinutes !== undefined ? { maxMinutes } : {}),
    ...(setting ? { setting } : {}),
    ...(sears ? { sears } : {}),
    ...(equipment ? { equipment: findEquipment(kitchen, equipment)?.id ?? equipment } : {}),
    ...(batch ? { batch } : {}),
  };
}

function timing({ step: { anchor, ahead }, prep }: Doing, serveMs: number) {
  const isServed = anchor?.to === 'serve';
  return {
    serveMs,
    ...(isServed ? { dueMs: serveMs - minutesToMs(anchor.offsetMinutes ?? 0) } : {}),
    ...(prep ? { prep } : {}),
    ...(ahead ? { ahead } : {}),
  };
}

const unassigned = (step: Step) => (step.probes ?? []).map((probe) => ({ ...probe, number: null }));

function toNode(doing: Doing, { recipe, path }: ServedRecipe, context: StepContext): Node {
  const { step, id, after } = doing;
  const { dish, meal, kitchen, selection, scaled, doings } = context;
  const options = chosenOptions(recipe, step.when, selection);
  const ingredients = stepIngredients(step, scaled, { options, all: doings });
  return {
    id,
    after,
    recipeId: recipe.id,
    dishId: path[0] ?? null,
    courseId: dish.course.id,
    stepId: step.id,
    text: step.text,
    detail: step.detail ?? [],
    kind: step.kind,
    minutes: stepDuration(step),
    options,
    probes: unassigned(step),
    allProbes: step.allProbes === true,
    changed: isChanged(meal.plan.adaptations ?? [], recipe.id, step),
    certainty: step.status ?? 'confirmed',
    order: 0,
    ...(ingredients.length > 0 ? { ingredients } : {}),
    ...optionalFields(doing, kitchen),
    ...timing(doing, toMs(dish.course.serveAt)),
  };
}

export interface ExpandContext {
  meal: Meal;
  kitchen: Kitchen;
  /** The recipes before any change for this meal, which say what a quantity was written for. */
  written: RecipeMap;
}

interface StepContext extends ExpandContext {
  dish: Dish;
  selection: Selection;
  scaled: ScaledIngredient[];
  /** All that is done of the recipe the step is in. */
  doings: Doing[];
}

/** Every step of one dish, its parts' first. */
export function expandDish(dish: Dish, context: ExpandContext): Node[] {
  const { meal, written } = context;
  const lastDone = new Map<string, string>();
  return flatten(dish.resolved).flatMap((resolved) => {
    const { recipe, path } = resolved;
    const prefix = `${path.join('/')}/`;
    const parts = new Map(
      [...lastDone].flatMap(([key, id]) =>
        key.startsWith(prefix) ? [[key.slice(prefix.length), id] as const] : [],
      ),
    );
    const selection = lookup(meal.selections, recipe.id) ?? {};
    const doings = doingsOf(resolved, selection, parts);
    for (const { step, id } of doings) lastDone.set(`${prefix}${step.id}`, id);
    const topics = topicsOf(recipe, doings);
    const scaled = scaledFor(resolved, meal, written);
    return doings.map((doing) => {
      const topic = topics.get(doing.id);
      const node = toNode(doing, resolved, { ...context, dish, selection, scaled, doings });
      return topic === undefined ? node : { ...node, topic };
    });
  });
}
