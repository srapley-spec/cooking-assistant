/** Turns a resolved dish into the steps to be placed, its parts' first. */
import { lookup } from '../lookup.ts';
import { isChanged } from '../meal/adapt.ts';
import { chosenOptions, type Selection } from '../meal/choose.ts';
import type { Dish, Meal } from '../meal/meal.ts';
import { flatten, type ResolvedRecipe } from '../meal/resolve.ts';
import { stepDuration } from '../minutes.ts';
import { minutesToMs, toMs } from '../time.ts';
import type { Kitchen, Step } from '../types.ts';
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

function timing({ step: { anchor }, prep }: Doing, serveMs: number) {
  const isServed = anchor?.to === 'serve';
  return {
    serveMs,
    ...(isServed ? { dueMs: serveMs - minutesToMs(anchor.offsetMinutes ?? 0) } : {}),
    ...(prep ? { prep } : {}),
  };
}

const unassigned = (step: Step) => (step.probes ?? []).map((probe) => ({ ...probe, number: null }));

function toNode(doing: Doing, { recipe, path }: ResolvedRecipe, context: ExpandContext): Node {
  const { step, id, after } = doing;
  const { dish, meal, kitchen, selection } = context;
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
    options: chosenOptions(recipe, step.when, selection),
    probes: unassigned(step),
    allProbes: step.allProbes === true,
    changed: isChanged(meal.plan.adaptations ?? [], recipe.id, step),
    certainty: step.status ?? 'confirmed',
    order: 0,
    ...optionalFields(doing, kitchen),
    ...timing(doing, toMs(dish.course.serveAt)),
  };
}

interface ExpandContext {
  dish: Dish;
  meal: Meal;
  kitchen: Kitchen;
  selection: Selection;
}

/** Every step of one dish, its parts' first. */
export function expandDish(dish: Dish, meal: Meal, kitchen: Kitchen): Node[] {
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
    return doings.map((doing) => {
      const topic = topics.get(doing.id);
      const node = toNode(doing, resolved, { dish, meal, kitchen, selection });
      return topic === undefined ? node : { ...node, topic };
    });
  });
}
