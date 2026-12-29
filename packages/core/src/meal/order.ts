/** The order of the steps in one recipe, as it is written. */
import type { Recipe, Step } from '../types.ts';

/** This step, and every step that waits for it, directly or through the steps between. */
export function waitingFor(steps: readonly Step[], id: string): Set<string> {
  const waiting = new Set([id]);
  const isNew = (step: Step, index: number) => {
    const after = step.after ?? [steps[index - 1]?.id ?? ''];
    return !waiting.has(step.id) && after.some((other) => waiting.has(other));
  };
  for (let next = steps.find(isNew); next; next = steps.find(isNew)) waiting.add(next.id);
  return waiting;
}

/** The choices that keep a step, each as one word to look up. */
const choicesOf = ({ when = {} }: Step) =>
  Object.entries(when).map(([choice, option]) => `${choice}=${option}`);

/** The steps that can come straight before this one, up to the first that is always there. */
function justBefore(steps: readonly Step[], step: Step, isThere: (step: Step) => boolean) {
  const earlier = steps.slice(0, steps.indexOf(step)).reverse();
  const nearest = earlier.findIndex(isThere);
  return nearest < 0 ? undefined : earlier.slice(0, nearest + 1);
}

/**
 * Whether a food has always been seared by the time a step is done, whatever the plan chooses. A
 * step can be left out by a choice: then nothing waits for it, and a step that waits for the one
 * before it waits for an earlier one instead. Anything unsure counts as not seared.
 */
export function isSearedBefore({ steps }: Recipe, step: Step, food: string): boolean {
  const answers = new Map<string, boolean>();
  const isReady = (one: Step, given: readonly string[]): boolean => {
    const known = [...new Set([...given, ...choicesOf(one)])].sort();
    const key = [one.id, ...known].join(' ');
    const answer = answers.get(key);
    if (answer !== undefined) return answer;
    // Steps that wait for each other in a circle never start, so they are not ready.
    answers.set(key, false);
    const isThere = (other: Step) => choicesOf(other).every((choice) => known.includes(choice));
    const hasSeared = (other: Step) =>
      other.sears?.includes(food) === true || isReady(other, known);
    const ready = one.after
      ? steps.some((other) => one.after?.includes(other.id) && isThere(other) && hasSeared(other))
      : (justBefore(steps, one, isThere)?.every(hasSeared) ?? false);
    answers.set(key, ready);
    return ready;
  };
  return isReady(step, []);
}
