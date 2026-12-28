import type { Meal } from '../meal/meal.ts';
import { duration } from '../minutes.ts';
import { minutesToMs, toMs } from '../time.ts';
import type { ExtraRow } from '../types.ts';
import type { Node } from './node.ts';

/** What an extra row's id starts with, in place of a dish. */
const EXTRA = 'extra';

function timing({ at, anchor }: ExtraRow, serveMs: number): Partial<Node> {
  if (at !== undefined) return { startMs: toMs(at) };
  if (!anchor) return {};
  if (anchor.to !== 'serve') return { prep: anchor.to };
  return { dueMs: serveMs - minutesToMs(anchor.offsetMinutes ?? 0) };
}

/** Things on the day that belong to no recipe, as steps like any other. */
export const extraRowNodes = ({ plan }: Meal): Node[] =>
  (plan.extraRows ?? []).map((row) => {
    const { id, text, minutes = 0, anchor } = row;
    const course =
      plan.courses.find((candidate) => candidate.id === anchor?.course) ?? plan.courses.at(-1);
    const serveMs = toMs(course?.serveAt ?? '');
    return {
      id: `${EXTRA}/${id}`,
      recipeId: null,
      dishId: null,
      courseId: anchor?.to === 'serve' ? (course?.id ?? null) : null,
      stepId: id,
      text,
      detail: [],
      kind: 'action',
      minutes: duration(minutes),
      options: [],
      probes: [],
      allProbes: false,
      after: [],
      changed: false,
      certainty: 'confirmed',
      order: 0,
      serveMs,
      ...timing(row, serveMs),
    };
  });
