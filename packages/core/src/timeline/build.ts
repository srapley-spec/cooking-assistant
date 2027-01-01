import { repeated } from '../lookup.ts';
import { prepareMeal, type MealOptions } from '../meal/meal.ts';
import type { Problem } from '../problem.ts';
import { offsetOf, toIso } from '../time.ts';
import type { Kitchen, Plan, RecipeMap } from '../types.ts';
import { aheadTimes, getAhead } from './ahead.ts';
import type { Slot } from './bookings.ts';
import { estimatedSteps } from './estimated.ts';
import { expandDish, type ExpandContext } from './expand.ts';
import { extraRowNodes } from './extra-rows.ts';
import { inOrder, plannedStep, type Node } from './node.ts';
import { DEFAULT_COOKS } from './clashes.ts';
import { placeSteps } from './place.ts';
import { splitPrep } from './prep.ts';
import { assignProbes, withHold } from './probes.ts';
import { usedAgain } from './used-again.ts';
import type { TimelineResult, TimelineStep } from './types.ts';

function timelineSteps(timed: Node[], slots: Map<string, Slot>, offset: number): TimelineStep[] {
  const awaited = new Set(timed.flatMap(({ after }) => after));
  const estimated = estimatedSteps(timed);
  const steps = timed.map((node) => {
    const { start, end } = slots.get(node.id) ?? { start: node.serveMs, end: node.serveMs };
    const isLast = !awaited.has(node.id) && node.startMs === undefined;
    const due = node.dueMs ?? (isLast ? node.serveMs : undefined);
    return {
      start,
      order: node.order,
      row: {
        ...plannedStep(node),
        start: toIso(start, offset),
        end: toIso(end, offset),
        ...(due !== undefined ? { dueBy: toIso(due, offset) } : {}),
        estimated: estimated.has(node.id),
      },
    };
  });
  return steps.sort((a, b) => a.start - b.start || a.order - b.order).map(({ row }) => row);
}

const failed = (errors: Problem[]): TimelineResult => ({ ok: false, errors });

function nodesOf(context: ExpandContext, { foodSafety }: MealOptions): Node[] {
  const { meal } = context;
  const dishes = meal.dishes.flatMap((dish) => expandDish(dish, context));
  return [...extraRowNodes(meal), ...dishes].map((node, order) => ({
    ...node,
    order,
    probes: node.probes.map((probe) => withHold(probe, foodSafety)),
  }));
}

/**
 * One timeline for the whole meal, worked back from each course's serve time. It never drops a
 * step or shortens one to make things fit: `findClashes` says what does not.
 */
export function buildTimeline(
  plan: Plan,
  recipes: RecipeMap,
  kitchen: Kitchen,
  options: MealOptions = {},
): TimelineResult {
  const prepared = prepareMeal(plan, recipes, options);
  if (!prepared.ok) return prepared;
  const { meal } = prepared;

  const nodes = nodesOf({ meal, kitchen }, options);
  const twice = repeated(nodes.map(({ id }) => id));
  if (twice.length > 0) {
    return failed(twice.map((path) => ({ path, message: 'names two different steps' })));
  }
  const { sorted, stuck } = inOrder(nodes);
  if (stuck.length > 0) {
    return failed(stuck.map(({ id }) => ({ path: id, message: 'waits for itself, in a circle' })));
  }
  const { prep, timed, errors } = splitPrep(getAhead(sorted, plan.ahead));
  if (errors.length > 0) return failed(errors);

  const slots = placeSteps(timed, kitchen, plan.cooks ?? DEFAULT_COOKS);
  const steps = timelineSteps(timed, slots, offsetOf(plan.courses[0]?.serveAt ?? ''));
  const marked = usedAgain();
  // What is done beforehand is done first, so it is marked first.
  const canGetAhead = aheadTimes(sorted);
  const early = prep.map(({ node, when }) => marked({ ...plannedStep(node), when }));
  return {
    ok: true,
    timeline: {
      steps: assignProbes(steps, kitchen).map(marked),
      prep: early,
      ...(canGetAhead.length > 0 && { canGetAhead }),
      notices: meal.notices,
    },
  };
}
