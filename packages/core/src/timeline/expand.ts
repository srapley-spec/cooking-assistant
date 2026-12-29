/** Turns a resolved dish into the steps to be placed: parts, options, batches and order. */
import { lookup } from '../lookup.ts';
import { isChanged } from '../meal/adapt.ts';
import { applies, chosenOptions, type Selection } from '../meal/choose.ts';
import type { Dish, Meal } from '../meal/meal.ts';
import { flatten, type ResolvedRecipe } from '../meal/resolve.ts';
import { stepDuration } from '../minutes.ts';
import { minutesToMs, toMs } from '../time.ts';
import type { Kitchen, Step } from '../types.ts';
import { findEquipment } from './kitchen.ts';
import type { Node } from './node.ts';
import type { PlannedStep, PrepTime } from './types.ts';

interface Batch {
  number: number;
  of: number;
  label: string;
}

/** One doing of a step: the step itself, and which batch it is if it is repeated. */
interface Doing {
  step: Step;
  id: string;
  batch?: Batch;
  /** What it waits for. */
  after: string[];
  prep?: PrepTime;
}

const DEFAULT_BATCH_LABEL = 'Batch';

/** The steps in the order they are done, with each repeated run written out batch by batch. */
function writeOut(steps: Step[], prefix: string): Doing[] {
  const first = steps.findIndex(({ repeat }) => repeat);
  const repeat = steps[first]?.repeat;
  const once = (step: Step): Doing => ({ step, id: `${prefix}/${step.id}`, after: [] });
  if (!repeat) return steps.map(once);
  const members = steps.filter(
    ({ id }, index) => index === first || (repeat.with ?? []).includes(id),
  );
  const batches = Array.from({ length: repeat.times }, (_, index) => ({
    number: index + 1,
    of: repeat.times,
    label: repeat.label ?? DEFAULT_BATCH_LABEL,
  }));
  return [
    ...steps.slice(0, first).map(once),
    ...batches.flatMap((batch) =>
      members.map((step) => ({
        step,
        batch,
        id: `${prefix}/${step.id}.${batch.number}`,
        after: [],
      })),
    ),
    ...steps
      .slice(first)
      .filter((step) => !members.includes(step))
      .map(once),
  ];
}

/** The last time a step is done, which is what a later step waits for. */
const lastOf = (doings: readonly Doing[], id: string) =>
  doings.findLast(({ step }) => step.id === id)?.id;

/**
 * What a step waits for. By default the one before it; otherwise the steps it names. A step that
 * was left out is no longer waited for. Within a batch, it waits for that batch's own steps, and
 * each batch waits for the one before.
 */
function waitsFor(doing: Doing, index: number, all: Doing[], parts: ReadonlyMap<string, string>) {
  const previous = all[index - 1];
  const { step, batch } = doing;
  const inBatch = all.filter((other) => batch && other.batch?.number === batch.number);
  const startsLaterBatch = batch && batch.number > 1 && inBatch[0] === doing;
  const named = step.after?.map((reference) =>
    reference.includes('/')
      ? parts.get(reference)
      : (inBatch.find((other) => other.step.id === reference)?.id ?? lastOf(all, reference)),
  );
  const ids = [...(named ?? [previous?.id]), startsLaterBatch ? previous?.id : undefined];
  return [...new Set(ids.filter((id) => id !== undefined))];
}

/** An anchor to the day before or the morning carries on to the steps after it. */
function markPrep(doings: Doing[]): Doing[] {
  let prep: PrepTime | undefined;
  return doings.map((doing) => {
    const to = doing.step.anchor?.to;
    if (to) prep = to === 'serve' ? undefined : to;
    return prep ? { ...doing, prep } : doing;
  });
}

/** Whether one step waits for another, directly or through the steps between. */
function waitsOn(doings: readonly Doing[], id: string, target: string): boolean {
  const seen = new Set<string>();
  const queue = [id];
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    if (next === target) return true;
    if (seen.has(next)) continue;
    seen.add(next);
    queue.push(...(doings.find((doing) => doing.id === next)?.after ?? []));
  }
  return false;
}

/**
 * Options of one split choice finish together, so whatever waits for the last step of one waits
 * for the last step of each, unless that one comes later still.
 */
function finishTogether(doings: Doing[], choiceId: string): Doing[] {
  const optionOf = ({ step }: Doing) => lookup(step.when, choiceId);
  const isLast = (doing: Doing) =>
    optionOf(doing) !== undefined &&
    !doing.step.anchor &&
    !doings.some((other) => optionOf(other) === optionOf(doing) && other.after.includes(doing.id));
  const last = doings.filter(isLast).map(({ id }) => id);
  return doings.reduce((all, doing) => {
    if (optionOf(doing) !== undefined || !doing.after.some((id) => last.includes(id))) return all;
    const also = last.filter((id) => !waitsOn(all, id, doing.id));
    const after = [...new Set([...doing.after, ...also])];
    return all.map((other) => (other.id === doing.id ? { ...doing, after } : other));
  }, doings);
}

/** One recipe's steps, given the last doing of each step in its parts. */
function doingsOf(
  { recipe, path }: ResolvedRecipe,
  selection: Selection,
  parts: ReadonlyMap<string, string>,
): Doing[] {
  const kept = recipe.steps.filter(({ when }) => applies(when, selection));
  const ordered = markPrep(writeOut(kept, path.join('/'))).map((doing, index, all) => ({
    ...doing,
    after: waitsFor(doing, index, all, parts),
  }));
  return (recipe.choices ?? [])
    .filter(({ split }) => split)
    .reduce((doings, { id }) => finishTogether(doings, id), ordered);
}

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
    return doings.map((doing) => toNode(doing, resolved, { dish, meal, kitchen, selection }));
  });
}
