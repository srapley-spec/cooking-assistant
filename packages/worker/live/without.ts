/** A running cook as it would be without something the assistant did to one step. Pure. */
import type { LiveStep, MarkRecord } from '@cooking-assistant/core';
import { moveStep, stepMoves } from './distances.ts';
import type { Change, LiveRecord, StepMoves } from './record.ts';
import type { RunningCook } from './running.ts';

export function withStep(record: LiveRecord, step: LiveStep): LiveRecord {
  const isNew = !record.steps.some(({ id }) => id === step.id);
  const steps = record.steps.map((other) => (other.id === step.id ? step : other));
  return { ...record, steps: isNew ? [...steps, step] : steps };
}

export function withMark(record: LiveRecord, stepId: string, mark: MarkRecord | null): LiveRecord {
  const others = Object.fromEntries(Object.entries(record.marks).filter(([id]) => id !== stepId));
  return { ...record, marks: mark ? { ...others, [stepId]: mark } : others };
}

/**
 * Takes a change off the list. Each move of the schedule remembers how far it moved things with
 * the change and without it, and from now on only one of those is true.
 */
export function dropChange(
  record: LiveRecord,
  dropped: Change,
  outcome: 'kept' | 'undone',
): LiveRecord {
  const others = record.changes.filter((change) => change !== dropped);
  const { stepId } = dropped;
  if (stepId === null) return { ...record, changes: others };
  const changes = others.map((change) => {
    const { moved } = change.before;
    const { [stepId]: instead, ...beneath } = moved?.beneath ?? {};
    if (!moved || !instead) return change;
    const steps = outcome === 'undone' ? instead : moved.steps;
    return { ...change, before: { ...change.before, moved: { ...moved, steps, beneath } } };
  });
  return { ...record, changes };
}

/** Moves the steps that the change held back or let go. One since marked or timed stays. */
function owed({ steps, marks }: LiveRecord, moves: StepMoves): LiveStep[] {
  return steps.map((step) => {
    const by = moves[step.id];
    return !by || step.timeSet || marks[step.id] ? step : moveStep(step, by, 1);
  });
}

export function without(from: LiveRecord, change: Change): LiveRecord {
  const record = dropChange(from, change, 'undone');
  const { stepId, before } = change;
  if (stepId === null) return record;
  if (before.step === null) {
    const steps = record.steps.filter(({ id }) => id !== stepId);
    return { ...withMark(record, stepId, null), steps };
  }
  const moved = { ...record, steps: owed(record, before.others ?? {}) };
  const stepped = before.step ? withStep(moved, before.step) : moved;
  return before.mark === undefined ? stepped : withMark(stepped, stepId, before.mark);
}

/**
 * Gives every step a new time. What each waiting change would put back is moved too, as if that
 * change had never been made, so undoing it later does not bring back an old time.
 */
export function retime(
  cook: RunningCook,
  move: (cook: RunningCook, beneath: string | null) => LiveStep[],
): LiveRecord {
  const { record } = cook;
  const steps = move(cook, null);
  const changes = record.changes.map((change) => {
    const { stepId, before } = change;
    if (stepId === null || before.step === null) return change;
    const instead = move(cook.asIf(without(record, change)), stepId);
    const step = instead.find(({ id }) => id === stepId);
    return {
      ...change,
      before: { ...before, ...(step && { step }), others: stepMoves(steps, instead) },
    };
  });
  return { ...record, steps, changes };
}
