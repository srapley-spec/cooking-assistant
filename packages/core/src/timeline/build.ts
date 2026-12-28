import { repeated } from '../lookup.ts';
import { prepareMeal, type Meal, type MealOptions } from '../meal/meal.ts';
import type { Problem } from '../problem.ts';
import { offsetOf, toIso } from '../time.ts';
import type { Kitchen, Plan, RecipeMap } from '../types.ts';
import type { Slot } from './bookings.ts';
import { expandDish } from './expand.ts';
import { extraRowNodes } from './extra-rows.ts';
import { inOrder, plannedStep, type Node } from './node.ts';
import { placeSteps } from './place.ts';
import { splitPrep } from './prep.ts';
import { assignProbes } from './probes.ts';
import type { TimelineResult, TimelineStep } from './types.ts';

/** A probe's end is a forecast, and so is everything after it until a hold takes up the slack. */
function estimatedSteps(sorted: readonly Node[]): Set<string> {
  const estimated = new Set<string>();
  const holds = new Set(sorted.filter(({ kind }) => kind === 'hold').map(({ id }) => id));
  for (const { id, kind, after } of sorted) {
    const follows = after.some((other) => estimated.has(other));
    if (kind === 'probe' || (follows && !holds.has(id))) estimated.add(id);
  }
  return estimated;
}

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

function nodesOf(meal: Meal, kitchen: Kitchen): Node[] {
  const dishes = meal.dishes.flatMap((dish) => expandDish(dish, meal, kitchen));
  return [...extraRowNodes(meal), ...dishes].map((node, order) => ({ ...node, order }));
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

  const nodes = nodesOf(meal, kitchen);
  const twice = repeated(nodes.map(({ id }) => id));
  if (twice.length > 0) {
    return failed(twice.map((path) => ({ path, message: 'names two different steps' })));
  }
  const { sorted, stuck } = inOrder(nodes);
  if (stuck.length > 0) {
    return failed(stuck.map(({ id }) => ({ path: id, message: 'waits for itself, in a circle' })));
  }
  const { prep, timed, errors } = splitPrep(sorted);
  if (errors.length > 0) return failed(errors);

  const slots = placeSteps(timed, kitchen);
  const steps = timelineSteps(timed, slots, offsetOf(plan.courses[0]?.serveAt ?? ''));
  return {
    ok: true,
    timeline: {
      steps: assignProbes(steps, kitchen),
      prep: prep.map(({ node, when }) => ({ ...plannedStep(node), when })),
      notices: meal.notices,
    },
  };
}
