/** Which part of a dish each step is about, such as the rice that goes with a curry. */
import type { Recipe } from '../types.ts';
import type { Doing } from './doings.ts';
import { followersOf, inOrder } from './node.ts';

/** The one ingredient group a step uses, if it uses only one. */
function groupUsed({ step }: Doing, groups: ReadonlyMap<string, string | undefined>) {
  const [group, ...others] = new Set((step.uses ?? []).map((id) => groups.get(id)));
  return others.length === 0 ? group : undefined;
}

/**
 * The topic of each step, by id. An ingredient group is a topic only if something in it is timed
 * by itself: "Rice" is, "For the tin" is not. A dish with fewer than two is about one thing, and
 * has none. A step that names no ingredients is about whatever it is done for.
 */
export function topicsOf(
  { ingredients }: Pick<Recipe, 'ingredients'>,
  doings: readonly Doing[],
): ReadonlyMap<string, string> {
  const groups = new Map(ingredients.map(({ id, group }) => [id, group]));
  const timed = doings.filter(({ step }) => step.kind !== 'action');
  const known = new Set(timed.flatMap((doing) => groupUsed(doing, groups) ?? []));
  const topics = new Map<string, string>();
  if (known.size < 2) return topics;

  const followers = followersOf(doings);
  for (const doing of inOrder(doings).sorted.toReversed()) {
    const doneFor = new Set((followers.get(doing.id) ?? []).map(({ id }) => topics.get(id)));
    const [only] = doneFor.size === 1 ? doneFor : [];
    const topic = doing.step.uses?.length ? groupUsed(doing, groups) : only;
    if (topic !== undefined && known.has(topic)) topics.set(doing.id, topic);
  }
  return topics;
}
