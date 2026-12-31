/** One recipe's steps as they are really done: options left out, batches written out, in order. */
import { lookup } from '../lookup.ts';
import { applies, type Selection } from '../meal/choose.ts';
import type { ResolvedRecipe } from '../meal/resolve.ts';
import type { Step } from '../types.ts';
import type { PrepTime } from './types.ts';

interface Batch {
  number: number;
  of: number;
  label: string;
}

/** One doing of a step: the step itself, and which batch it is if it is repeated. */
export interface Doing {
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

/** An anchor to the day before or the morning carries on to the steps after it, unless it says not. */
function markPrep(doings: Doing[]): Doing[] {
  let carried: PrepTime | undefined;
  return doings.map((doing) => {
    const { to, only = false } = doing.step.anchor ?? {};
    const own = to === 'serve' ? undefined : to;
    if (to && !only) carried = own;
    const prep = to ? own : carried;
    return prep ? { ...doing, prep } : doing;
  });
}

/** Whether one step waits for another, directly or through the steps between. */
export function waitsOn(doings: readonly Doing[], id: string, target: string): boolean {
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
export function doingsOf(
  { recipe, path }: Pick<ResolvedRecipe, 'recipe' | 'path'>,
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
