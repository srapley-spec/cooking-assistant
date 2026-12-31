/** What is done the day before or that morning, given timers once somebody starts it. */
import {
  startPrep,
  type Busy,
  type LiveStep,
  type Marks,
  type PrepBlock,
} from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import type { CookSeed, LiveRecord } from './record.ts';
import type { RunningCook } from './running.ts';
import { liveStep } from './planned-step.ts';

/**
 * A block without the steps already dealt with. Whatever waited for one of those waits for what
 * that step waited for, so the order stays.
 */
export function withoutMarked(block: PrepBlock, marks: Marks): PrepBlock {
  const byId = new Map(block.steps.map((step) => [step.id, step]));
  const still = (id: string): string[] =>
    marks[id] ? (byId.get(id)?.after ?? []).flatMap(still) : [id];
  const steps = block.steps
    .filter(({ id }) => !marks[id])
    .map((step) => ({ ...step, after: [...new Set(step.after.flatMap(still))] }));
  return { ...block, steps };
}

const timesOf = (steps: LiveStep[]): LiveRecord['planned'] =>
  Object.fromEntries(steps.map(({ id, start, end }) => [id, { start, end }]));

/** A step the cook already has stays as it is, even if the plan has changed since. */
function withSteps(record: LiveRecord, steps: LiveStep[]): LiveRecord {
  const present = new Set(record.steps.map(({ id }) => id));
  const added = steps.filter(({ id }) => !present.has(id));
  return {
    ...record,
    steps: [...record.steps, ...added],
    planned: { ...record.planned, ...timesOf(added) },
  };
}

export interface PrepRequest {
  block: PrepBlock;
  /** The timed steps of the meal it is for. What they need is kept free. */
  meal: readonly Busy[];
}

/** Starts a block now, around what is already going on. Steps already in the cook stay as they are. */
export function addPrep(
  { record, steps }: RunningCook,
  { block, meal }: PrepRequest,
  now: string,
): LiveRecord {
  const present = new Set(record.steps.map(({ id }) => id));
  const isNew = ({ id }: { id: string }) => !present.has(id);
  const others = [...steps.filter(({ id }) => !record.marks[id]), ...meal.filter(isNew)];
  const wanted = { ...block, steps: block.steps.filter(isNew) };
  const timed = startPrep(wanted, { at: now, kitchen: record.kitchen, others });
  return withSteps(record, timed.map(liveStep));
}

export function requirePrepOnly(record: LiveRecord): LiveRecord {
  if (!record.prepOnly) throw new ApiError('conflict', 'A cook is already in progress.');
  return record;
}

/** Turns a cook that held only prep into the cook of the whole meal. The prep carries on. */
export function joinMeal(record: LiveRecord, seed: CookSeed, now: string): LiveRecord {
  requirePrepOnly(record);
  const { pins, mode, prep, courses, kitchen, hotHolding, foodKinds = [] } = seed;
  const meal = { pins, mode, prep, courses, kitchen, hotHolding, foodKinds };
  // Moving the prep did not move the meal, and nor does undoing that later.
  const changes = record.changes.map(({ before, ...change }) => ({
    ...change,
    before: before.moved ? { ...before, moved: { ...before.moved, minutes: 0 } } : before,
  }));
  const joined = { ...record, ...meal, changes, prepOnly: false, heardAt: now, shiftMinutes: 0 };
  return withSteps(joined, seed.steps);
}

/**
 * Whether nothing is left to do in a cook that was only for prep. An ended cook cannot be changed,
 * so it waits until a person has settled everything the assistant did.
 */
export const isPrepOver = ({ prepOnly, steps, marks, changes }: LiveRecord): boolean =>
  prepOnly && changes.length === 0 && steps.every(({ id }) => marks[id]);
