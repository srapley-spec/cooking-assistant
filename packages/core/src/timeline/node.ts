import { omit } from '../lookup.ts';
import type { PlannedStep, PrepTime } from './types.ts';

/** A step on its way to becoming a row: what it is, and what decides its time. */
export interface Node extends PlannedStep {
  /** Its place in the plan as written, which settles any tie. */
  order: number;
  /** The end the meal sets for it, from its own anchor. */
  dueMs?: number;
  /** An exact start, for a row that has one. */
  startMs?: number;
  /** The serve time of its course, which it ends by if nothing else follows it. */
  serveMs: number;
  prep?: PrepTime;
  /** The earliest it can be done, if the plan is to get ahead. */
  ahead?: PrepTime;
}

/** The row on its own, without what decided its time. */
export const plannedStep = (node: Node): PlannedStep =>
  omit(node, ['order', 'dueMs', 'startMs', 'serveMs', 'prep', 'ahead']);

type Ordered = Pick<PlannedStep, 'id'> & Partial<Pick<PlannedStep, 'after'>>;

export type Followers<S extends Ordered = Node> = ReadonlyMap<string, readonly S[]>;

/** For each step, the steps that wait for it. */
export function followersOf<S extends Ordered>(nodes: readonly S[]): Followers<S> {
  const followers = new Map<string, S[]>(nodes.map(({ id }) => [id, []]));
  for (const node of nodes) {
    for (const id of node.after ?? []) followers.get(id)?.push(node);
  }
  return followers;
}

/** The steps with each after everything it waits for, or the ones caught in a circle. */
export function inOrder<S extends Ordered>(nodes: readonly S[]): { sorted: S[]; stuck: S[] } {
  const known = new Set(nodes.map(({ id }) => id));
  const done = new Set<string>();
  const sorted: S[] = [];
  let waiting = [...nodes];
  for (;;) {
    const next = waiting.find(({ after = [] }) =>
      after.every((id) => done.has(id) || !known.has(id)),
    );
    if (!next) return { sorted, stuck: waiting };
    done.add(next.id);
    sorted.push(next);
    waiting = waiting.filter((node) => node !== next);
  }
}
