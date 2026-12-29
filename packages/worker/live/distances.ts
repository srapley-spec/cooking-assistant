/** How far steps have moved, kept as distances so that other moves can come in between. Pure. */
import type { LiveStep } from '@cooking-assistant/core';
import type { StepMove, StepMoves } from './record.ts';
import { later } from './time.ts';

export const distance = (from: string, to: string) => Date.parse(to) - Date.parse(from);

function stepMove(before: LiveStep, after: LiveStep): StepMove {
  return {
    start: distance(before.start, after.start),
    end: distance(before.end, after.end),
    dueBy: before.dueBy && after.dueBy ? distance(before.dueBy, after.dueBy) : 0,
  };
}

/** By step id. A step that did not move is left out. */
export function stepMoves(before: readonly LiveStep[], after: readonly LiveStep[]): StepMoves {
  const now = new Map(after.map((step) => [step.id, step]));
  const moves = before.flatMap((step) => {
    const by = stepMove(step, now.get(step.id) ?? step);
    return Object.values(by).some((far) => far !== 0) ? [[step.id, by] as const] : [];
  });
  return Object.fromEntries(moves);
}

export function moveStep(step: LiveStep, { start, end, dueBy }: StepMove, sign: 1 | -1): LiveStep {
  return {
    ...step,
    start: later(step.start, sign * start),
    end: later(step.end, sign * end),
    ...(step.dueBy !== undefined && { dueBy: later(step.dueBy, sign * dueBy) }),
  };
}
