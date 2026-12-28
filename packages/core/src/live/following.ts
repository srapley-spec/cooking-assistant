/** Which steps wait for which in a running cook. */
import { followersOf } from '../timeline/node.ts';
import type { LiveStep, Marks } from './types.ts';

/** What a step waits for once the skipped steps are gone: whatever they were waiting for. */
function waitsFor(step: LiveStep, skipped: ReadonlyMap<string, LiveStep>): string[] {
  const seen = new Set<string>();
  const look = (ids: readonly string[]): string[] =>
    ids.flatMap((id) => {
      if (seen.has(id)) return [];
      seen.add(id);
      const gone = skipped.get(id);
      return gone ? look(gone.after ?? []) : [id];
    });
  return look(step.after ?? []);
}

/** The steps still in the cook. What waited for a skipped step waits for what came before it. */
export function withoutSkipped(steps: readonly LiveStep[], marks: Marks): LiveStep[] {
  const isSkipped = ({ id }: LiveStep) => marks[id]?.mark === 'skipped';
  const skipped = new Map(steps.filter(isSkipped).map((step) => [step.id, step]));
  return steps
    .filter((step) => !isSkipped(step))
    .map((step) => ({ ...step, after: waitsFor(step, skipped) }));
}

/** Every step that waits for one of these, directly or not, looking no further than `stop`. */
export function allFollowing(
  from: readonly string[],
  steps: readonly LiveStep[],
  stop: (step: LiveStep) => boolean = () => false,
): Set<string> {
  const followers = followersOf(steps);
  const found = new Set<string>();
  const queue = [...from];
  for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
    for (const step of followers.get(id) ?? []) {
      if (found.has(step.id) || stop(step)) continue;
      found.add(step.id);
      queue.push(step.id);
    }
  }
  return found;
}
