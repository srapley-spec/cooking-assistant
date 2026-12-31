/** Putting a probe in some food, or taking it out, during a cook. Pure: record in, record out. */
import {
  isStillMeasured,
  takenAt,
  omit,
  placesOf,
  type FoodKind,
  type LiveStep,
  type ProbePlace,
  type ProbePut,
  type StepProbe,
} from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import { findStep } from './changes.ts';
import { probeSource } from './house.ts';
import { isHeldBefore } from './probe-uses.ts';
import type { LiveRecord } from './record.ts';
import type { RunningCook } from './running.ts';
import { isAfter } from './time.ts';
import { dropChange, withStep } from './without.ts';

export interface ProbeChoice {
  number: number;
  /** Null when it is in nothing. */
  place: ProbePut | null;
}

/** The time now, and from when a probe says something about a place it is put in now. */
export interface When {
  now: string;
  placed: (number: number) => string;
}

const MEASURABLE = new Set<LiveStep['kind']>(['probe', 'fixed']);

const probeIn = ({ probes = [] }: LiveStep, number: number): StepProbe | undefined =>
  probes.find((probe) => probe.number === number);

/** The numbers of the probes this kitchen has. */
export const probeNumbers = ({ kitchen }: Pick<LiveRecord, 'kitchen'>): number[] =>
  Array.from({ length: kitchen.probes }, (_, index) => index + 1).filter(probeSource);

const refuse = (message: string): never => {
  throw new ApiError('invalid', message);
};

/** The kind of food picked. It has to be said where the step is known to cook one with a rule. */
function kindOf(
  { foodKinds = [] }: LiveRecord,
  step: LiveStep,
  food: ProbePut['food'],
): FoodKind | undefined {
  if (food === undefined && step.foods) return refuse('food: Say what kind of food it is.');
  const kind = foodKinds.find(({ id }) => id === food);
  return food && !kind ? refuse('food: That kind of food is not known.') : kind;
}

function newPlace(record: LiveRecord, step: LiveStep, chosen: ProbePut): ProbePlace {
  const { label, target, food } = chosen;
  if (target === undefined) return refuse('target: Say how hot it has to get.');
  if (!MEASURABLE.has(step.kind)) {
    return refuse('stepId: Only something that is cooking can have a probe.');
  }
  const { minimum = target, hold } = kindOf(record, step, food) ?? {};
  if (target < minimum) return refuse(`target: That food is only safe from ${minimum}°C.`);
  return { label, target, ...(hold && { hold }), added: true };
}

/** The place chosen. The target of one the step already has is not changed from here. */
function placeFor(record: LiveRecord, step: LiveStep, chosen: ProbePut): ProbePlace {
  const known = placesOf(step).find(({ label }) => label === chosen.label);
  if (!known) return newPlace(record, step, chosen);
  if (chosen.target !== undefined) {
    throw new ApiError('conflict', 'That part is there already, with a target of its own.');
  }
  return known;
}

/** With a place more to wait for, a step ends only once every probe in it has got there. */
function withPlace(step: LiveStep, place: ProbePlace): LiveStep {
  const places = placesOf(step);
  if (places.some(({ label }) => label === place.label)) return step;
  const { timeSet } = step;
  return {
    ...(step.kind === 'fixed' ? omit(step, ['timeSet']) : step),
    ...(step.kind === 'fixed' && { wasTimer: { ...(timeSet && { timeSet }) } }),
    kind: 'probe',
    places: [...places, place],
    allProbes: true,
  };
}

/** What it sends counts once it has settled. Before that it says how hot the last food was. */
function measuredBy(step: LiveStep, place: ProbePlace, number: number, when: When): LiveStep {
  const { label, target, hold } = place;
  const others = (step.probes ?? []).filter((probe) => probe.label !== label);
  const probe: StepProbe = {
    ...{ number, label, target, ...(hold && { hold }) },
    ...{ since: when.placed(number), settling: true },
  };
  const places = placesOf(step).map((one) => (one.label === label ? omit(one, ['emptied']) : one));
  // It may have been called ready by what the wrong probe said.
  return { ...omit(step, ['reachedAt', 'restReadyAt']), places, probes: [...others, probe] };
}

/** A place that only a person asked for goes with its probe. One of the recipe has to be checked. */
function withoutProbe(step: LiveStep, number: number): LiveStep {
  const taken = probeIn(step, number);
  const probes = (step.probes ?? []).filter((probe) => probe !== taken);
  const places = placesOf(step).flatMap((place): ProbePlace[] => {
    if (place.label !== taken?.label) return [place];
    return place.added ? [] : [{ ...place, emptied: true }];
  });
  const left = { ...step, probes, places };
  if (!step.wasTimer || places.some(({ added }) => added)) return left;
  return { ...omit(left, ['wasTimer']), kind: 'fixed', ...step.wasTimer };
}

/** Whether two steps need their probes at the same time. */
function areTogether(one: LiveStep, other: LiveStep, now: string): boolean {
  const haveBegun = !isAfter(one.start, now) && !isAfter(other.start, now);
  return haveBegun || (isAfter(one.end, other.start) && isAfter(other.end, one.start));
}

interface Work {
  cook: RunningCook;
  record: LiveRecord;
  when: When;
}

/** The steps still to be measured that need this probe while one step does, and that step. */
function wantedWith(
  { cook, record, when }: Work,
  { number, stepId }: { number: number; stepId: string },
) {
  const timed = findStep(cook, stepId);
  return record.steps.filter(
    (step) =>
      probeIn(step, number) &&
      (step.id === stepId ||
        (isStillMeasured(step, record.marks) &&
          areTogether(findStep(cook, step.id), timed, when.now))),
  );
}

/**
 * Gives the place a probe was taken from another. That is the one it changed places with, if there
 * was one. Food that is not in yet can have any that is free: nobody has put a probe in it.
 */
function replaced(
  { cook, record, when }: Work,
  { step, lost, spare }: { step: LiveStep; lost: number; spare: number | undefined },
): LiveStep {
  const place = placesOf(step).find(({ label }) => label === probeIn(step, lost)?.label);
  const isIn = !isAfter(findStep(cook, step.id).start, when.now);
  const wanted = [...(spare === undefined ? [] : [spare]), ...(isIn ? [] : probeNumbers(record))];
  const isFree = (number: number) =>
    number !== lost && wantedWith({ cook, record, when }, { number, stepId: step.id }).length === 0;
  const found = wanted.find(isFree);
  const left = withoutProbe(step, lost);
  return place && found !== undefined
    ? measuredBy({ ...step, probes: left.probes ?? [] }, place, found, when)
    : left;
}

function takeOut(cook: RunningCook, number: number): LiveRecord {
  const { record } = cook;
  const steps = record.steps.map((step) =>
    probeIn(step, number) && isStillMeasured(step, record.marks)
      ? withoutProbe(step, number)
      : step,
  );
  return { ...record, steps };
}

function putIn(running: RunningCook, number: number, chosen: ProbePut, when: When): LiveRecord {
  const { record: before } = running;
  const { stepId } = chosen;
  const step = findStep(before, stepId);
  if (before.marks[stepId]) throw new ApiError('conflict', 'That step is already finished.');
  const place = placeFor(before, step, chosen);
  const earlier = step.probes?.find(({ label }) => label === place.label)?.number;
  if (earlier === number && !isHeldBefore(running, { number, stepId }, when.now)) return before;
  // It is waited for again, whatever the wrong probe said.
  const again = {
    ...omit(step, ['reachedAt', 'restReadyAt']),
    probes: (step.probes ?? []).filter((one) => one.number !== earlier),
  };
  const cook = running.asIf(
    withStep(before, measuredBy(withPlace(again, place), place, number, when)),
  );
  // What else needs this probe now, looked at before anything moves.
  const losing = wantedWith({ cook, record: before, when }, { number, stepId });
  // Free first, so that the two can change places.
  let record = withStep(before, withPlace(again, place));
  for (const { id } of losing) {
    const from = findStep(record, id);
    record = withStep(
      record,
      replaced({ cook, record, when }, { step: from, lost: number, spare: earlier }),
    );
  }
  return withStep(record, measuredBy(findStep(record, stepId), place, number, when));
}

/** A person said it, so what the assistant had done to those steps is theirs now. */
function settled(before: LiveRecord, after: LiveRecord): LiveRecord {
  const same = new Set(before.steps);
  const touched = new Set(after.steps.filter((step) => !same.has(step)).map(({ id }) => id));
  return after.changes
    .filter(({ stepId }) => stepId !== null && touched.has(stepId))
    .reduce((record, change) => dropChange(record, change, 'kept'), after);
}

/** A cook begun before places were kept is given them, so that none is lost with its probe. */
const withPlaces = (record: LiveRecord): LiveRecord => ({
  ...record,
  steps: record.steps.map((step) =>
    step.probes && !step.places ? { ...step, places: placesOf(step) } : step,
  ),
});

/** Two steps still to be measured that need the same probe at the same time. */
interface Shared {
  number: number;
  steps: [LiveStep, LiveStep];
}

function sharedIn({ record, steps }: RunningCook, now: string): Shared[] {
  const waiting = steps.filter((step) => isStillMeasured(step, record.marks));
  return waiting.flatMap((one, index) =>
    waiting
      .slice(index + 1)
      .filter((other) => areTogether(one, other, now))
      .flatMap((other) =>
        (one.probes ?? [])
          .filter(({ number }) => probeIn(other, number))
          .map(({ number }): Shared => ({ number, steps: [one, other] })),
      ),
  );
}

const sharedName = ({ number, steps }: Shared) =>
  [number, ...steps.map(({ id }) => id).sort()].join('\n');

/** Whichever a person has just put it in keeps it, or else whichever it is really in. */
function loserOf({ number, steps }: Shared, { number: moved, place }: ProbeChoice, now: string) {
  const chosen = steps.find(({ id }) => number === moved && id === place?.stepId);
  if (chosen) return steps.find((step) => step !== chosen);
  const took = (step: LiveStep) => Date.parse(takenAt(step, probeIn(step, number) ?? {}));
  const [first, last] = steps.toSorted((a, b) => took(a) - took(b));
  return last && isAfter(last.start, now) ? last : first;
}

/**
 * Food that is waited for again, or for longer, can now need a probe while something else does.
 * One of the two gets another, or none. What the plan itself shared is left alone.
 */
function withNoneShared(cook: RunningCook, next: LiveRecord, choice: ProbeChoice, when: When) {
  const known = new Set(sharedIn(cook, when.now).map(sharedName));
  const seen = new Set<string>();
  let record = next;
  for (;;) {
    const timed = cook.asIf(record);
    const shared = sharedIn(timed, when.now).find((one) => !known.has(sharedName(one)));
    const loser = shared && loserOf(shared, choice, when.now);
    if (!loser) return record;
    const step = findStep(record, loser.id);
    const lost = shared.number;
    // The second time round it goes without, so that this always ends.
    record = withStep(
      record,
      seen.has(loser.id)
        ? withoutProbe(step, lost)
        : replaced({ cook: timed, record, when }, { step, lost, spare: undefined }),
    );
    seen.add(loser.id);
  }
}

/** One probe is in one place at a time, and one place has one probe. */
export function assignProbe(
  running: RunningCook,
  { number, place }: ProbeChoice,
  when: When,
): LiveRecord {
  const cook = running.asIf(withPlaces(running.record));
  if (!probeNumbers(cook.record).includes(number)) {
    throw new ApiError('not-found', 'There is no probe with that number.');
  }
  const next = place ? putIn(cook, number, place, when) : takeOut(cook, number);
  return settled(cook.record, withNoneShared(cook, next, { number, place }, when));
}
